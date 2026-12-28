# Tutorial Layout: the M&W Railroad

The examples in this guide come from a working EX-CSB1 layout. Its files are published with the guide so you
can open them and follow along. The WiFi name and password in them are made up.

!!! warning "Explore it, don't flash it"
    These files describe one particular layout's wiring. Uploading them to your own hardware could drive
    outputs that are wired differently. Use them to learn the editors, then set up your own device.

## Get the files

Save these into one new, empty folder:

[config.h](assets/example-layout/config.h){ download } ·
[myAutomation.h](assets/example-layout/myAutomation.h){ download } ·
[myStartup.h](assets/example-layout/myStartup.h){ download } ·
[myRoster.h](assets/example-layout/myRoster.h){ download } ·
[myTurnouts.h](assets/example-layout/myTurnouts.h){ download } ·
[mySensors.h](assets/example-layout/mySensors.h){ download } ·
[mySignals.h](assets/example-layout/mySignals.h){ download } ·
[myRoutes.h](assets/example-layout/myRoutes.h){ download } ·
[mySequences.h](assets/example-layout/mySequences.h){ download } ·
[myAutomations.h](assets/example-layout/myAutomations.h){ download } ·
[myEvents.h](assets/example-layout/myEvents.h){ download } ·
[myAliases.h](assets/example-layout/myAliases.h){ download }

Then choose **Load from Folder** on the home screen and pick that folder. Saving writes your changes back into
it, so keep a spare copy if you want to start again.

## What's on the layout

| Part | Details | Read more |
|---|---|---|
| Command station | EX-CSB1 with stacked EX-8874 shield, 132×64 OLED, WiFi | [General + WiFi](config/general-wifi.md) |
| Accessory boards | Two PCA9685 servo boards, three PCA9555 sensor boards, one NeoPixel driver | [Accessories](config/accessories.md) |
| Track power | Four tracks, all powered on at startup | [Startup](config/startup.md) |
| Locomotives | Twelve, in Steam and Diesel folders, with three shared function lists | [Roster](config/roster.md) |
| Turnouts | Servo turnouts, hidden fast-acting twins and three virtual crossovers | [Turnouts](config/turnouts.md) |
| Sensors | Seven, including reverse-loop approaches and a panel button | [Sensors](config/sensors.md) |
| Signals | Two NeoPixel crossover indicators | [Signals](config/signals.md) |
| Routes | Yard Reverse and Standard Loop | [Routes](config/routes.md) |
| Event handlers | Automatic turnout setting, reverse loop and crossover control | [Event Handlers](config/event-handlers.md) |

The layout has no sequences or automations, so those two pages use their own examples.
