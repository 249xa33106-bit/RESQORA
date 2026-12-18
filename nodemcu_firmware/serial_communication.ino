// Serial Communication between NodeMCU ESP8266 and Arduino Uno

String latestTelemetryJson = "";
unsigned long lastArduinoRxMs = 0;
const unsigned long ARDUINO_TIMEOUT_MS = 2000;
String rxBuffer = "";

void initSerialComm() {
  Serial.begin(115200);
  rxBuffer.reserve(256);
}

void processSerialComm() {
  while (Serial.available() > 0) {
    char c = (char)Serial.read();
    if (c == '\n') {
      rxBuffer.trim();
      if (rxBuffer.startsWith("{") && rxBuffer.endsWith("}")) {
        latestTelemetryJson = rxBuffer;
        lastArduinoRxMs = millis();
      }
      rxBuffer = "";
    } else if (rxBuffer.length() < 250) {
      rxBuffer += c;
    }
  }
}

void sendDriveToArduino(const String& cmd, int speed) {
  Serial.print("CMD:");
  Serial.print(cmd);
  Serial.print(",");
  Serial.println(speed);
}

void sendStopToArduino(bool emergency) {
  if (emergency) {
    Serial.println("CMD:ESTOP,0");
  } else {
    Serial.println("CMD:STOP,0");
  }
}
