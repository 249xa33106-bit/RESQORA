// Sensor Monitoring Module
// HC-SR04 Ultrasonic, LM35 Temperature, MQ-2 Gas, MQ-7 CO, PIR Motion

const int PIN_TRIG = 11;
const int PIN_ECHO = 12;
const int PIN_PIR  = 2;
const int PIN_LM35 = A0;
const int PIN_MQ2  = A1;
const int PIN_MQ7  = A2;

const unsigned long WARMUP_DURATION_MS = 20000;

int sensorDistanceCm = -1;
float sensorTempC = 0.0;
int sensorMq2Raw = 0;
int sensorMq7Raw = 0;
bool sensorMotion = false;
bool sensorWarmupDone = false;

void initSensors() {
  pinMode(PIN_TRIG, OUTPUT);
  pinMode(PIN_ECHO, INPUT);
  pinMode(PIN_PIR, INPUT);
}

int readUltrasonicCm() {
  digitalWrite(PIN_TRIG, LOW);
  delayMicroseconds(2);
  digitalWrite(PIN_TRIG, HIGH);
  delayMicroseconds(10);
  digitalWrite(PIN_TRIG, LOW);

  long duration = pulseIn(PIN_ECHO, HIGH, 25000); // ~4.3m timeout
  if (duration == 0) {
    return -1; // Invalid / out-of-range reading
  }
  int cm = (int)(duration * 0.0343 / 2.0);
  if (cm <= 0 || cm > 400) {
    return -1;
  }
  return cm;
}

void updateSensors() {
  sensorDistanceCm = readUltrasonicCm();

  int lm35Raw = analogRead(PIN_LM35);
  float voltageMv = (lm35Raw / 1023.0) * 5000.0;
  sensorTempC = voltageMv / 10.0;

  sensorMq2Raw = analogRead(PIN_MQ2);
  sensorMq7Raw = analogRead(PIN_MQ7);
  sensorMotion = (digitalRead(PIN_PIR) == HIGH);
  sensorWarmupDone = (millis() >= WARMUP_DURATION_MS);
}
