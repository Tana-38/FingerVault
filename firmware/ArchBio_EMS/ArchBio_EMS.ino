// FingerVault - Arduino Uno firmware (R307S + 74LS138 + 74LS153)
// Talks to the web app over USB serial (9600 baud), one text line per message.
//
// PC -> Arduino            Arduino -> PC
//   PING                     PONG
//   INFO                     INFO:<capacity>:<count>:<securityLevel>
//   ENROLL:<id>              MSG:... (prompts)  then OK:ENROLL:<id> | ERR:ENROLL:<reason>
//   VERIFY                   MSG:... then MATCH:<id>:<confidence>:<IN|OUT> | NOMATCH | ERR:VERIFY:<reason>
//                            (1st tap = IN, 2nd tap = OUT, 3rd = IN again ...)
//   DELETE:<id>              OK:DELETE:<id> | ERR:DELETE:<reason>
//   EMPTY                    OK:EMPTY | ERR:EMPTY:<reason>
//   (boot)                   READY:<capacity>
//   (button pressed)         BTN:<0..3>

#include <Adafruit_Fingerprint.h>
#include <SoftwareSerial.h> 

// ---------- Pins ----------
// R307S: sensor TXD -> D2, sensor RXD -> D3
SoftwareSerial mySerial(3, 2);
Adafruit_Fingerprint finger(&mySerial);

// 74138 decoder inputs (status LEDs)
const byte DEC_A = 4;
const byte DEC_B = 5;
const byte DEC_C = 6;

// 74153 multiplexer (4 push buttons on 1C0..1C3, output 1Y)
const byte MUX_S0 = 7;   // 74153 pin 14 (A)
const byte MUX_S1 = 8;   // 74153 pin 2  (B)
const byte MUX_Y  = 9;   // 74153 pin 7  (1Y)

const byte BUZZER = 11;  // ACTIVE buzzer (+ to D11)

// 74138 output -> LED meaning
const byte LED_READY   = 0;  // Y0 blue
const byte LED_ENROLL  = 1;  // Y1 yellow
const byte LED_SCAN    = 2;  // Y2 white
const byte LED_GRANTED = 3;  // Y3 green
const byte LED_DENIED  = 4;  // Y4 red
const byte LED_DELETE  = 5;  // Y5 orange
const byte LED_ERROR   = 6;  // Y6 red (2nd)
// Y7 spare

uint16_t sensorCapacity = 0;
bool sensorOK = false;

char cmdBuf[24];
byte cmdLen = 0;

bool btnPrev[4] = {false, false, false, false};

// Who is inside: one bit per sensor slot (1024 slots = 128 bytes). All OUT at boot,
// so after a reset or reconnect the next tap for everyone is IN.
const uint16_t MAX_IDS = 1024;
uint8_t inside[MAX_IDS / 8];

bool isInside(uint16_t id) { return inside[id >> 3] & (1 << (id & 7)); }
void setInside(uint16_t id, bool in) {
  if (id >= MAX_IDS) return;
  if (in) inside[id >> 3] |= (1 << (id & 7));
  else    inside[id >> 3] &= ~(1 << (id & 7));
}

// ---------- Helpers ----------
void setLed(byte n) {
  digitalWrite(DEC_A, n & 1);
  digitalWrite(DEC_B, (n >> 1) & 1);
  digitalWrite(DEC_C, (n >> 2) & 1);
}

void beep(byte times, unsigned int ms) {
  for (byte i = 0; i < times; i++) {
    digitalWrite(BUZZER, HIGH);
    delay(ms);
    digitalWrite(BUZZER, LOW);
    if (i + 1 < times) delay(ms);
  }
}

void msg(const __FlashStringHelper *t) {
  Serial.print(F("MSG:"));
  Serial.println(t);
}

void err(const __FlashStringHelper *what, const __FlashStringHelper *why) {
  Serial.print(F("ERR:"));
  Serial.print(what);
  Serial.print(':');
  Serial.println(why);
  setLed(LED_ERROR);
  beep(2, 150);
}

// Read button n (0..3) through the 74153
bool readButton(byte n) {
  digitalWrite(MUX_S0, n & 1);
  digitalWrite(MUX_S1, (n >> 1) & 1);
  delayMicroseconds(10);
  return digitalRead(MUX_Y) == HIGH;
}

void pollButtons() {
  for (byte i = 0; i < 4; i++) {
    bool now = readButton(i);
    if (now && !btnPrev[i]) {
      delay(30);                       // debounce
      if (readButton(i)) {
        Serial.print(F("BTN:"));
        Serial.println(i);
        beep(1, 30);
      }
    }
    btnPrev[i] = now;
  }
}

// Wait for a finger image (15 s timeout)
bool captureFinger() {
  unsigned long start = millis();
  while (millis() - start < 15000UL) {
    uint8_t p = finger.getImage();
    if (p == FINGERPRINT_OK) return true;
    if (p != FINGERPRINT_NOFINGER) delay(200);
    delay(80);
  }
  return false;
}

bool waitRemove() {
  unsigned long start = millis();
  while (millis() - start < 10000UL) {
    if (finger.getImage() == FINGERPRINT_NOFINGER) return true;
    delay(100);
  }
  return false;
}

// Try to reach the sensor at 57600 (default) and then 9600. Safe to call again later.
bool connectSensor() {
  const uint32_t rates[2] = {57600, 9600};
  for (byte i = 0; i < 2; i++) {
    finger.begin(rates[i]);
    delay(300);
    if (finger.verifyPassword()) {
      sensorOK = true;
      if (finger.getParameters() == FINGERPRINT_OK) sensorCapacity = finger.capacity;
      return true;
    }
  }
  sensorOK = false;
  return false;
}

// ---------- Commands ----------
void doInfo() {
  if (!sensorOK && !connectSensor()) { err(F("INFO"), F("sensor not connected")); return; }
  if (finger.getParameters() != FINGERPRINT_OK) { err(F("INFO"), F("read params failed")); return; }
  sensorCapacity = finger.capacity;
  if (finger.getTemplateCount() != FINGERPRINT_OK) { err(F("INFO"), F("read count failed")); return; }
  Serial.print(F("INFO:"));
  Serial.print(finger.capacity);
  Serial.print(':');
  Serial.print(finger.templateCount);
  Serial.print(':');
  Serial.println(finger.security_level);
}

void doEnroll(int id) {
  if (!sensorOK && !connectSensor()) { err(F("ENROLL"), F("sensor not connected")); return; }
  if (id < 1 || id >= (int)sensorCapacity) { err(F("ENROLL"), F("id out of range")); return; }

  setLed(LED_ENROLL);
  uint8_t p;

  msg(F("Place finger (scan 1 of 2)"));
  if (!captureFinger()) { err(F("ENROLL"), F("timeout scan 1")); return; }
  if (finger.image2Tz(1) != FINGERPRINT_OK) { err(F("ENROLL"), F("bad image 1, try again")); return; }
  beep(1, 60);

  msg(F("Remove finger"));
  if (!waitRemove()) { err(F("ENROLL"), F("finger not removed")); return; }
  delay(500);

  msg(F("Place the SAME finger again (scan 2 of 2)"));
  if (!captureFinger()) { err(F("ENROLL"), F("timeout scan 2")); return; }
  if (finger.image2Tz(2) != FINGERPRINT_OK) { err(F("ENROLL"), F("bad image 2, try again")); return; }
  beep(1, 60);

  msg(F("Creating model"));
  p = finger.createModel();
  if (p == FINGERPRINT_ENROLLMISMATCH) { err(F("ENROLL"), F("scans did not match")); return; }
  if (p != FINGERPRINT_OK) { err(F("ENROLL"), F("model failed")); return; }

  p = finger.storeModel(id);
  if (p != FINGERPRINT_OK) { err(F("ENROLL"), F("store failed")); return; }

  Serial.print(F("OK:ENROLL:"));
  Serial.println(id);
  setLed(LED_GRANTED);
  beep(2, 80);
  delay(1200);
}

void doVerify() {
  if (!sensorOK && !connectSensor()) { err(F("VERIFY"), F("sensor not connected")); return; }
  setLed(LED_SCAN);
  msg(F("Place finger to verify"));

  if (!captureFinger()) { err(F("VERIFY"), F("timeout")); return; }
  if (finger.image2Tz() != FINGERPRINT_OK) { err(F("VERIFY"), F("bad image, try again")); return; }

  uint8_t p = finger.fingerSearch();
  if (p == FINGERPRINT_OK) {
    uint16_t id = finger.fingerID;
    if (id >= MAX_IDS) { err(F("VERIFY"), F("id out of range")); return; }
    bool goingIn = !isInside(id);              // tap once = IN, tap again = OUT
    setInside(id, goingIn);
    Serial.print(F("MATCH:"));
    Serial.print(id);
    Serial.print(':');
    Serial.print(finger.confidence);
    Serial.println(goingIn ? F(":IN") : F(":OUT"));
    setLed(LED_GRANTED);
    beep(goingIn ? 1 : 2, 200);                // one beep IN, two beeps OUT
  } else if (p == FINGERPRINT_NOTFOUND) {
    Serial.println(F("NOMATCH"));
    setLed(LED_DENIED);
    beep(3, 100);
  } else {
    err(F("VERIFY"), F("search failed"));
    return;
  }
  delay(1500);
}

void doDelete(int id) {
  if (!sensorOK && !connectSensor()) { err(F("DELETE"), F("sensor not connected")); return; }
  if (id < 1 || id >= (int)sensorCapacity) { err(F("DELETE"), F("id out of range")); return; }
  setLed(LED_DELETE);
  if (finger.deleteModel(id) == FINGERPRINT_OK) {
    setInside(id, false);                      // a deleted person is no longer inside
    Serial.print(F("OK:DELETE:"));
    Serial.println(id);
    beep(1, 100);
    delay(800);
  } else {
    err(F("DELETE"), F("sensor refused"));
  }
}

void doEmpty() {
  if (!sensorOK && !connectSensor()) { err(F("EMPTY"), F("sensor not connected")); return; }
  setLed(LED_DELETE);
  if (finger.emptyDatabase() == FINGERPRINT_OK) {
    memset(inside, 0, sizeof(inside));
    Serial.println(F("OK:EMPTY"));
    beep(2, 100);
  } else {
    err(F("EMPTY"), F("sensor refused"));
  }
}

void runCommand(const char *c) {
  if (strcmp(c, "PING") == 0)               Serial.println(F("PONG"));
  else if (strcmp(c, "INFO") == 0)          doInfo();
  else if (strcmp(c, "VERIFY") == 0)        doVerify();
  else if (strcmp(c, "EMPTY") == 0)         doEmpty();
  else if (strncmp(c, "ENROLL:", 7) == 0)   doEnroll(atoi(c + 7));
  else if (strncmp(c, "DELETE:", 7) == 0)   doDelete(atoi(c + 7));
  else                                      Serial.println(F("ERR:CMD:unknown command"));
  setLed(LED_READY);
}

void handleSerial() {
  while (Serial.available()) {
    char c = Serial.read();
    if (c == '\n' || c == '\r') {
      if (cmdLen) {
        cmdBuf[cmdLen] = 0;
        runCommand(cmdBuf);
        cmdLen = 0;
      }
    } else if (cmdLen < sizeof(cmdBuf) - 1) {
      cmdBuf[cmdLen++] = c;
    }
  }
}

// ---------- Arduino entry points ----------
void setup() {
  pinMode(DEC_A, OUTPUT);
  pinMode(DEC_B, OUTPUT);
  pinMode(DEC_C, OUTPUT);
  pinMode(MUX_S0, OUTPUT);
  pinMode(MUX_S1, OUTPUT);
  pinMode(MUX_Y, INPUT);
  pinMode(BUZZER, OUTPUT);
  digitalWrite(BUZZER, LOW);

  // LED self test: walk through Y0..Y6
  for (byte i = 0; i < 7; i++) { setLed(i); delay(120); }

  Serial.begin(9600);
  delay(500);

  if (connectSensor()) {
    setLed(LED_READY);
    Serial.print(F("READY:"));
    Serial.println(sensorCapacity);
  } else {
    setLed(LED_ERROR);
    Serial.println(F("ERR:SENSOR:R307S not found, check wiring"));
  }
}

void loop() {
  handleSerial();
  pollButtons();
}