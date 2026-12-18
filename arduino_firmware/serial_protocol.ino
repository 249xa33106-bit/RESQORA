// Serial Protocol & Main Loop for Arduino Uno

String serialRxBuf = "";
unsigned long lastTelemetryTxMs = 0;
const unsigned long TELEMETRY_INTERVAL_MS = 250;

extern int sensorDistanceCm;
extern float sensorTempC;
extern int sensorMq2Raw;
extern int sensorMq7Raw;
extern bool sensorMotion;
extern bool sensorWarmupDone;
extern String currentMotorStatus;

void initMotors();
void initSensors();
void updateSensors();
void enforceSafetyRules();
void executeSafeDrive(const String& cmd, int speed);

void setup() {
  Serial.begin(115200);
  serialRxBuf.reserve(64);
  initMotors();
  initSensors();
}

void parseCommandLine(const String& line) {
  if (!line.startsWith("CMD:")) return;
  String payload = line.substring(4);
  int commaIdx = payload.indexOf(',');
  if (commaIdx < 0) return;

  String cmd = payload.substring(0, commaIdx);
  int speed = payload.substring(commaIdx + 1).toInt();
  cmd.trim();

  executeSafeDrive(cmd, speed);
}

void sendTelemetryJson() {
  Serial.print("{\"distance_cm\":");
  Serial.print(sensorDistanceCm);
  Serial.print(",\"temperature_c\":");
  Serial.print(sensorTempC, 1);
  Serial.print(",\"mq2_raw\":");
  Serial.print(sensorMq2Raw);
  Serial.print(",\"mq7_raw\":");
  Serial.print(sensorMq7Raw);
  Serial.print(",\"motion\":");
  Serial.print(sensorMotion ? "true" : "false");
  Serial.print(",\"motor_status\":\"");
  Serial.print(currentMotorStatus);
  Serial.print("\",\"sensor_warmup\":");
  Serial.print(sensorWarmupDone ? "true" : "false");
  Serial.println("}");
}

void loop() {
  while (Serial.available() > 0) {
    char c = (char)Serial.read();
    if (c == '\n') {
      serialRxBuf.trim();
      parseCommandLine(serialRxBuf);
      serialRxBuf = "";
    } else if (serialRxBuf.length() < 60) {
      serialRxBuf += c;
    }
  }

  updateSensors();
  enforceSafetyRules();

  if (millis() - lastTelemetryTxMs >= TELEMETRY_INTERVAL_MS) {
    lastTelemetryTxMs = millis();
    sendTelemetryJson();
  }
}
