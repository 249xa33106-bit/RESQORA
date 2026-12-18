// Motor Control Module (L298N / Dual H-Bridge)
// Left Motor: ENA (PWM), IN1, IN2
// Right Motor: ENB (PWM), IN3, IN4

const int PIN_ENA = 5;
const int PIN_IN1 = 6;
const int PIN_IN2 = 7;
const int PIN_IN3 = 8;
const int PIN_IN4 = 9;
const int PIN_ENB = 10;

const int MAX_PWM = 255;
String currentMotorStatus = "STOP";

void initMotors() {
  pinMode(PIN_ENA, OUTPUT);
  pinMode(PIN_IN1, OUTPUT);
  pinMode(PIN_IN2, OUTPUT);
  pinMode(PIN_IN3, OUTPUT);
  pinMode(PIN_IN4, OUTPUT);
  pinMode(PIN_ENB, OUTPUT);
  stopMotors("STOP");
}

void stopMotors(const char* reason) {
  analogWrite(PIN_ENA, 0);
  analogWrite(PIN_ENB, 0);
  digitalWrite(PIN_IN1, LOW);
  digitalWrite(PIN_IN2, LOW);
  digitalWrite(PIN_IN3, LOW);
  digitalWrite(PIN_IN4, LOW);
  currentMotorStatus = reason;
}

void driveMotors(const String& cmd, int speed) {
  int pwm = constrain(speed, 0, MAX_PWM);

  if (cmd == "FORWARD") {
    digitalWrite(PIN_IN1, HIGH);
    digitalWrite(PIN_IN2, LOW);
    digitalWrite(PIN_IN3, HIGH);
    digitalWrite(PIN_IN4, LOW);
    analogWrite(PIN_ENA, pwm);
    analogWrite(PIN_ENB, pwm);
    currentMotorStatus = "FORWARD";
  } else if (cmd == "REVERSE") {
    digitalWrite(PIN_IN1, LOW);
    digitalWrite(PIN_IN2, HIGH);
    digitalWrite(PIN_IN3, LOW);
    digitalWrite(PIN_IN4, HIGH);
    analogWrite(PIN_ENA, pwm);
    analogWrite(PIN_ENB, pwm);
    currentMotorStatus = "REVERSE";
  } else if (cmd == "LEFT") {
    digitalWrite(PIN_IN1, LOW);
    digitalWrite(PIN_IN2, HIGH);
    digitalWrite(PIN_IN3, HIGH);
    digitalWrite(PIN_IN4, LOW);
    analogWrite(PIN_ENA, pwm);
    analogWrite(PIN_ENB, pwm);
    currentMotorStatus = "LEFT";
  } else if (cmd == "RIGHT") {
    digitalWrite(PIN_IN1, HIGH);
    digitalWrite(PIN_IN2, LOW);
    digitalWrite(PIN_IN3, LOW);
    digitalWrite(PIN_IN4, HIGH);
    analogWrite(PIN_ENA, pwm);
    analogWrite(PIN_ENB, pwm);
    currentMotorStatus = "RIGHT";
  } else {
    stopMotors("STOP");
  }
}
