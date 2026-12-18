#include <ESP8266WiFi.h>
#include <ESP8266WebServer.h>
#include <LittleFS.h>

// Configurable Wi-Fi Access Point settings
const char* AP_SSID = "RESQORA";
const char* AP_PASS = "resqora2026"; // Minimum 8 chars for WPA2-PSK

IPAddress apIP(192, 168, 10, 1);
IPAddress apGateway(192, 168, 10, 1);
IPAddress apSubnet(255, 255, 255, 0);

ESP8266WebServer server(80);

// Forward declarations from other modules
void initSerialComm();
void processSerialComm();
void initWebServer();

void initAccessPoint() {
  WiFi.mode(WIFI_AP);
  WiFi.softAPConfig(apIP, apGateway, apSubnet);
  WiFi.softAP(AP_SSID, AP_PASS);
}

void setup() {
  initSerialComm();
  initAccessPoint();
  initWebServer();
}

void loop() {
  server.handleClient();
  processSerialComm();
}
