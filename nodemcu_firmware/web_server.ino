// Web Server & REST API endpoints for RESQORA

extern String latestTelemetryJson;
extern unsigned long lastArduinoRxMs;
extern const unsigned long ARDUINO_TIMEOUT_MS;

void sendDriveToArduino(const String& cmd, int speed);
void sendStopToArduino(bool emergency);

String extractJsonString(const String& body, const char* key) {
  String pattern = String("\"") + key + "\":\"";
  int start = body.indexOf(pattern);
  if (start < 0) return "";
  start += pattern.length();
  int end = body.indexOf("\"", start);
  if (end < 0) return "";
  return body.substring(start, end);
}

int extractJsonInt(const String& body, const char* key, int fallback) {
  String pattern = String("\"") + key + "\":";
  int start = body.indexOf(pattern);
  if (start < 0) return fallback;
  start += pattern.length();
  int end = start;
  while (end < (int)body.length() && (isDigit(body[end]) || body[end] == '-')) {
    end++;
  }
  if (end == start) return fallback;
  return body.substring(start, end).toInt();
}

void handleApiStatus() {
  bool arduinoOnline = (millis() - lastArduinoRxMs) < ARDUINO_TIMEOUT_MS;
  unsigned long uptimeSec = millis() / 1000;

  if (!arduinoOnline || latestTelemetryJson.length() == 0) {
    String fallback = "{\"arduino_connected\":false,\"uptime_s\":" + String(uptimeSec) + ",\"motor_status\":\"STOP\"}";
    server.send(200, "application/json", fallback);
    return;
  }

  // Inject arduino_connected and uptime_s into Arduino's JSON object
  String out = latestTelemetryJson;
  int braceIdx = out.lastIndexOf('}');
  if (braceIdx > 0) {
    out = out.substring(0, braceIdx) +
          ",\"arduino_connected\":true,\"uptime_s\":" + String(uptimeSec) + "}";
  }
  server.send(200, "application/json", out);
}

void handleApiControl() {
  if (!server.hasArg("plain")) {
    server.send(400, "application/json", "{\"error\":\"Missing JSON body\"}");
    return;
  }
  String body = server.arg("plain");
  String cmd = extractJsonString(body, "command");
  int speed = extractJsonInt(body, "speed", 0);

  if (cmd != "FORWARD" && cmd != "REVERSE" && cmd != "LEFT" && cmd != "RIGHT") {
    server.send(400, "application/json", "{\"error\":\"Invalid command\"}");
    return;
  }
  speed = constrain(speed, 0, 255);
  sendDriveToArduino(cmd, speed);
  server.send(200, "application/json", "{\"status\":\"OK\",\"command\":\"" + cmd + "\"}");
}

void handleApiStop() {
  bool emergency = false;
  if (server.hasArg("plain")) {
    String body = server.arg("plain");
    if (body.indexOf("\"emergency\":true") >= 0) {
      emergency = true;
    }
  }
  sendStopToArduino(emergency);
  server.send(200, "application/json", "{\"status\":\"STOPPED\"}");
}

void initWebServer() {
  LittleFS.begin();

  server.serveStatic("/", LittleFS, "/index.html");
  server.serveStatic("/index.html", LittleFS, "/index.html");
  server.serveStatic("/style.css", LittleFS, "/style.css");
  server.serveStatic("/script.js", LittleFS, "/script.js");

  server.on("/api/status", HTTP_GET, handleApiStatus);
  server.on("/api/control", HTTP_POST, handleApiControl);
  server.on("/api/stop", HTTP_POST, handleApiStop);

  server.onNotFound([]() {
    server.send(404, "application/json", "{\"error\":\"Not found\"}");
  });

  server.begin();
}
