// ==== DCC-Rail-Commander Required Includes ====
// These #includes are managed by DCC-Rail-Commander.
// Do not remove them — they are required for the installer to function correctly.
#include "myRoster.h"
#include "myTurnouts.h"
#include "myStartup.h"
#include "mySignals.h"
#include "myRoutes.h"
#include "myEvents.h"
#include "myAliases.h"
// ==== DCC-Rail-Commander Required Includes ====

// ==== DCC-Rail-Commander HAL Devices ====
// This HAL Devices block is managed by DCC-Rail-Commander.
// Do not edit inside this block manually.
// HAL(board=pca9685_sh, label="Turnouts 1")
HAL(PCA9685, 100, 16, 0x40)
// HAL(board=rt_dcd_16, label="Block Sensor 1")
HAL(PCA9555, 116, 16, 0x20)
// HAL(board=pca9685_sh, label="Turnouts 2")
HAL(PCA9685, 132, 16, 0x41)
// HAL(board=pca9555_sh, label="Sensors 1")
HAL(PCA9555, 148, 16, 0x21)
// HAL(board=pca9555_sh, label="PCA9555")
HAL(PCA9555, 164, 16, 0x22)
// HAL(board=neopixel, label="NeoPixel Driver")
HAL(NeoPixel, 180, 100, NEO_GRB, 0x60)
// ==== DCC-Rail-Commander HAL Devices ====