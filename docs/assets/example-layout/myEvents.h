// =============================================================================
// DCC-Rail-Commander v1.0.0-beta.1
// This file (myEvents.h) is managed by DCC-Rail-Commander — manual edits are preserved
// but may be reformatted on the next save. See https://dcc-ex.com for docs.
// Last saved: 2026-12-25T22:03:15.944Z
// =============================================================================
// @tree: Auto Turnout Actions
// @id: 5tiamj
// @type: sensor-active
ONBUTTON(InnerLoopWest) // Throw 'Reverse Loop Entry'
THROW(Reverse_Loop_Entry_Instant)
DONE

// @tree: Auto Turnout Actions
// @id: o3urpn
// @type: sensor-active
ONBUTTON(InnerLoopNorth) // Throw 'WY_1'
THROW(WY_1_Instant)
DONE

// @tree: Auto Turnout Actions
// @id: uab9e0
// @type: sensor-active
ONBUTTON(North_Siding_Main_Turnout) // Close 'Siding North'
CLOSE(Station_Siding_North_Instant)
DONE

// @tree: Auto Turnout Actions
// @id: gpi1hn
// @type: sensor-active
ONBUTTON(North_Siding_Diverging_Turnout) // Throw 'Siding North'
THROW(Station_Siding_North_Instant)
DONE

// @tree: Station Crossover
// @id: aimj6j
ONTHROW(crossover_1) // On Virtual Station Crossover Thrown
RED(station_crossover)
BLINK(station_crossover, 250, 250)
THROW(station_crossover_1_1)
THROW(station_crossover_1_2)
THROW(station_crossover_1_3)
THROW(station_crossover_1_4)
DELAY(2000)
RED(station_crossover)
DONE

// @tree: Station Crossover
// @id: hul6df
ONCLOSE(crossover_1) // On Virtual Station Crossover Closed
GREEN(station_crossover)
BLINK(station_crossover, 250, 250)
CLOSE(station_crossover_1_1)
CLOSE(station_crossover_1_2)
CLOSE(station_crossover_1_3)
CLOSE(station_crossover_1_4)
DELAY(2000)
GREEN(station_crossover)
DONE

// @tree: Yard Reverse Crossover
// @id: lhrid1
ONCLOSE(yard_reverse_crossover) // Yard Crossover Close
CLOSE(yard_reverse_crossover_2)
CLOSE(yard_reverse_crossover_1)
DONE

// @tree: Yard Reverse Crossover
// @id: ydkcr2
ONTHROW(yard_reverse_crossover) // Yard Crossover Thrown
THROW(yard_reverse_crossover_2)
THROW(yard_reverse_crossover_1)
DONE

// @tree: Yard Crossover
// @id: zqbe2v
ONCLOSE(rear_yard_crossover) // On Virtual Rear Yard Crossover Closed
GREEN(rear_yard_crossover_status)
BLINK(rear_yard_crossover_status, 250, 250)
CLOSE(rear_yard_crossover_1)
CLOSE(rear_yard_crossover_2)
CLOSE(rear_yard_crossover_3)
CLOSE(rear_yard_crossover_4)
DELAY(2000)
GREEN(rear_yard_crossover_status)
DONE

// @tree: Yard Crossover
// @id: nj3jdk
ONTHROW(rear_yard_crossover) // On Virtual Rear Yard Crossover Thrown
RED(rear_yard_crossover_status)
BLINK(rear_yard_crossover_status, 250, 250)
THROW(rear_yard_crossover_1)
THROW(rear_yard_crossover_2)
THROW(rear_yard_crossover_3)
THROW(rear_yard_crossover_4)
DELAY(2000)
RED(rear_yard_crossover_status)
DONE

// @tree: Console/Buttons
// @id: y265hs
// Toggle Station Crossover
ONBUTTON(Crossover_Station_Toggle) // Station Crossover toggle
PRINT("button pressed with 2 second delay")
TOGGLE_TURNOUT(crossover_1)
DELAY(2000)
PRINT("Post  delay")
DONE

// @tree: Auto Turnout Actions
// @id: iosgj3
ONSENSOR(ReverseLoop_Diverging) // Auto reverse loop (diverging track approach)
THROW(Reverse_Loop_Instant)
CLOSE(Reverse_Loop_Entry_Instant)
DONE

// @tree: Auto Turnout Actions
// @id: 3mgv08
ONSENSOR(ReverseLoop_Through) // Auto reverse loop (through track approach)
CLOSE(Reverse_Loop_Entry_Instant)
CLOSE(Reverse_Loop_Instant)
DONE