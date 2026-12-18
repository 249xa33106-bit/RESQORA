// Independent Safety System Module

const int OBSTACLE_STOP_CM = 25;
const unsigned long CMD_TIMEOUT_MS = 600;

unsigned long lastCmdRxMs = 0;
bool estopLatched = false;

extern int sensorDistanceCm;
extern String currentMotorStatus;

void stopMotors(const char* reason);
void driveMotors(const String& cmd, int speed);

void triggerEmergencyStop() {
  estopLatched = true;
  stopMotors("E-STOP");
}

void clearEmergencyStop() {
  estopLatched = false;
}

bool isForwardBlocked() {
  // Block forward movement if obstacle is within threshold
  if (sensorDistanceCm > 0 && sensorDistanceCm <= OBSTACLE_STOP_CM) {
    return true;
  }
  return false;
}

void executeSafeDrive(const String& cmd, int speed) {
  lastCmdRxMs = millis();

  if (cmd == "ESTOP") {
    triggerEmergencyStop();
    return;
  }

  if (cmd == "STOP") {
    clearEmergencyStop();
    stopMotors("STOP");
    return;
  }

  if (estopLatched) {
    stopMotors("E-STOP");
    return;
  }

  if (cmd == "FORWARD" && isForwardBlocked()) {
    stopMotors("STOP");
    return;
  }

  driveMotors(cmd, speed);
}

void enforceSafetyRules() {
  // Automatic motor stop on communication timeout
  if (currentMotorStatus != "STOP" && currentMotorStatus != "E-STOP") {
    if (millis() - lastCmdRxMs > CMD_TIMEOUT_MS) {
      stopMotors("STOP");
    }
  }

  // Continuous obstacle check while moving forward
  if (currentMotorStatus == "FORWARD" && isForwardBlocked()) {
    stopMotors("STOP");
  }
}
