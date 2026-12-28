// ==== DCC-Rail-Commander Device Configuration ====
//   Name:     EX-CSB1
//   Port:     /dev/ttyACM0
//   FQBN:     esp32:esp32:esp32
//   Protocol: serial
//   Updated:  2026-12-26T21:16:56.267Z
// ==== DCC-Rail-Commander Device Configuration ====
// ==== DCCEX-Commander Device Configuration ====
//   Name:     EX-CSB1 (DCC-EX CommandStation Board 1)
//   Port:     /dev/ttyACM0
//   FQBN:     esp32:esp32:esp32
//   Protocol: serial
//   Updated:  2026-08-21T17:20:35.744Z
// ==== DCCEX-Commander Device Configuration ====

#define IP_PORT 2560

#define MOTOR_SHIELD_TYPE EXCSB1_WITH_EX8874
#define OLED_DRIVER 132,64
#define SCROLLMODE 1
#define WIFI_HOSTNAME "dccex"
#define WIFI_SSID "MyRailroadWiFi"
#define WIFI_PASSWORD "changeme123"
#define ENABLE_WIFI true
#define DISABLE_EEPROM

