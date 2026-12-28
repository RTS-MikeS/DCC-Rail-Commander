// =============================================================================
// DCC-Rail-Commander v1.0.0-beta.1
// This file (myRoster.h) is managed by DCC-Rail-Commander — manual edits are preserved
// but may be reformatted on the next save. See https://dcc-ex.com for docs.
// Last saved: 2026-12-25T22:01:57.479Z
// =============================================================================
#define LokSound5 "Lights/Bell/Airhorn/*Coupler/Dyn Brake///Squeal/Sound/Drive Hold/Loco Brake/Radiator/Dimmer//Handbrake/Isolation Switch/Air Dryers/Auto Brake/Sanding Valve/Short Air Let Off/Compressor/Air Dryer/Cab Door/Engine Compart Doors/Reverser Center/ Shutters/Notch Up/Notch Down/Notch logic/Auto Brake Emergency/Auto Brake/Sound Fader"
#define AMTRAK_CHARGER_ALC_42 "Headlights/Bell/Horn/*Short Horn/*Whoosh/Train Brake/Prime Mover Ignition/Headlight Dimmer/Mute/Dynamic Brakes/*Notch Up/*Notch Down/*Coupler Close/*Coupler Release/Brake Release/Traction Motor Blower/Momentum/*Crew Alert/Random Whoosh/*Grade-Crossing Quill/*Forward Quill/*Reverse Quill/Stop Horn/Rotate Horn/Windshield Wipers/*Departing Announcement/*Arriving Announcement"
#define CSX_1869_C_O_HERITAGE_PAINT_F "Lights/Bell/Airhorn/*Short Horn/Dyn Brake/RPM + Startup/RPM-  Shutdown/Dimmer/Mute/Grade Crossing/Straight-to-Eight/Train Brake/Brake Select/Coupler/Switching Mode/Handbrake/HEP Mode/Fuel Loading/General Service/Straigh-to-idel/Auxillary HEP Gen/Sander Valve/Cab Chatter/All Aboard/Light 1/Cab Light/Light 2/Light 3/Light 4" // friendlyName: "Tsunami 2 GE ES44AC"

// @tree: Steam
ROSTER(1, "Thomas", "//Whistle/*Short Whistle/Blowdown////Mute") // F2/F3/F4/F8
// @tree: Diesel/CSX
ROSTER(6211, "CSX GP40 #6211", LokSound5) // Bachman with ESU LokSound 5
// @tree: Diesel/Amtrak
ROSTER(301, "Amtrak Charger ALC-42 #301", AMTRAK_CHARGER_ALC_42) // TCS WOWSound
// @tree: Diesel/Amtrak
ROSTER(305, "Amtrak Charger ALC-42 #305", AMTRAK_CHARGER_ALC_42) // TCS WOWSound
// @tree: Diesel
ROSTER(53, "B&O E8/9 #53", "Lights") // Motor control only with lights. Lights currently don't work
// @tree: Diesel/CSX
ROSTER(801, "CSX SD80MAC #801", LokSound5) // Kato with ESU LokSound 5
// @tree: Diesel
ROSTER(6262, "Penn Central SD40 #6262", "Lights/Bell/Horn/*Short Horn/Dynamic Brakes///Dimmer/Mute///Brake Set//Couple or Uncouple/Momentum Drive/////////All Aboard///Notch Up/ Notch Down")
// @tree: Steam
ROSTER(1601, "C&0 Allegheny #1601", "Lights/Bell/Air Horn/Coupler/Coast Mode/Fader/Disable Brake Squeal/Shunting Mode/Drive Sounds/Heavy Load/Independent Brake/Coal Shoveling/Dimmer/Curve Squeal/Air Pump/Slow Spitter Valve/Injector/Auto Brakes/Dumping Ash/Blowdown/Safety Valve/Sanding Valve/Dumping/Dynamo/Stoker/Water Refill")
// @tree: Diesel/CSX
ROSTER(1869, " CSX #1869, C&O Heritage Paint", CSX_1869_C_O_HERITAGE_PAINT_F) // Tsunami 2
// @tree: Diesel/CSX
ROSTER(1973, "CSX #1973, Chessie System Heritage Paint", CSX_1869_C_O_HERITAGE_PAINT_F) // Tsunami 2
// @tree: Steam
ROSTER(611, "N&W 611", "Headlights/Bell/Whistle/Steam/Coast Mode/Class Lights/Cab Light/Water REfill/Sounds/Heavy Load/Independent Brake/Grade Crossing/Disable Brake Squeal/Coupler Crank/Air Pump variable/Air pump slow/Injector/Auto Brakes/Ash Dump/Blowdown/Safety Valve/Curve Squeal/Rod Clank Off/Oil Headlight/Stoker/Sanding Valve////Sound Fader") // N&W 611
// @tree: Diesel/Amtrak
ROSTER(1000, "Amtrak Switcher", "Light/Bell/Horn/*Short Horn/Dynamic Brakes/*RPM +/*RPM -//Mute/*Grade Crossing/Straight to 8/Brake Squeal/Brake Select/*Couple & Uncouple/Half-speed & momentum override/Handbrake Set/Head End Power Mode/Fuel Loading/General Service/*Straight to Idle/Aux HEP Generator/Sander Valve/Cab Chatter/*All Aboard")