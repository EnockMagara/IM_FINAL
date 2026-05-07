/*
 * digital_candle.ino — Flame Keeper Game
 *
 * WIRING:
 *   Button: orient so FLAT sides face the breadboard center gap.
 *   One wire from left side → Pin 2  |  one wire from right side → GND
 *   (INPUT_PULLUP: reads LOW when pressed, HIGH when open)
 *
 *   Pot center pin → A0  |  outer pins → 5V and GND
 *
 * SERIAL PROTOCOL:
 *   "PRESS"     — button just pressed
 *   "RELEASE"   — button just released
 *   "POT:value" — potentiometer value 0-1023 (sent every loop)
 *
 * DEBUG: open Serial Monitor at 9600 — you should see:
 *   "BTN:HIGH" when not pressed, "BTN:LOW" when pressed
 *   If it shows BTN:LOW without pressing, rotate the button 90deg.
 */

const int BUTTON_PIN = 2;
const int POT_PIN    = A0;

bool wasPressed = false;

void setup() {
  pinMode(BUTTON_PIN, INPUT_PULLUP);
  Serial.begin(9600);
  Serial.println("Ready. BTN:HIGH = open, BTN:LOW = pressed.");
}

void loop() {
  bool pressed = (digitalRead(BUTTON_PIN) == LOW);

  // DEBUG LINE — remove once button is confirmed working
  Serial.print("BTN:");
  Serial.print(pressed ? "LOW " : "HIGH");
  Serial.print("  |  ");

  if (pressed && !wasPressed)  Serial.println("PRESS");
  if (!pressed && wasPressed)  Serial.println("RELEASE");
  wasPressed = pressed;

  Serial.print("POT:");
  Serial.println(analogRead(POT_PIN));

  delay(30);
}
