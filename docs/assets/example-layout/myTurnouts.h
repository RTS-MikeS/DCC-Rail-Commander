// =============================================================================
// DCC-Rail-Commander v1.0.0-beta.1
// This file (myTurnouts.h) is managed by DCC-Rail-Commander — manual edits are preserved
// but may be reformatted on the next save. See https://dcc-ex.com for docs.
// Last saved: 2026-12-25T22:01:57.480Z
// =============================================================================
SERVO_TURNOUT(1, 100, 270, 340, Slow, "Station Siding North")
// @tree: #17
SERVO_TURNOUT(2, 101, 300, 371, Slow, HIDDEN) // yard_reverse_crossover_1
// @tree: #17
SERVO_TURNOUT(3, 102, 280, 320, Slow, HIDDEN) // yard_reverse_crossover_2
SERVO_TURNOUT(4, 103, 275, 330, Slow, "NY reverse")
SERVO_TURNOUT(5, 104, 340, 280, Slow, "WY 1")
SERVO_TURNOUT(6, 105, 335, 270, Slow, "Reverse Loop")
SERVO_TURNOUT(8, 106, 299, 378, Slow, "Reverse Loop Entry") // Entry off the mainline
SERVO_TURNOUT(7, 105, 335, 270, Instant, HIDDEN) // Reverse Loop Instant
SERVO_TURNOUT(9, 106, 299, 378, Instant, HIDDEN) // Reverse Loop Entry Instant
SERVO_TURNOUT(10, 104, 340, 280, Instant, HIDDEN)
SERVO_TURNOUT(11, 100, 270, 340, Instant, HIDDEN)
// @tree: #14
SERVO_TURNOUT(12, 107, 400, 261, Slow, HIDDEN)
// @tree: #14
SERVO_TURNOUT(13, 108, 277, 409, Slow, HIDDEN)
// @tree: #14
SERVO_TURNOUT(15, 109, 406, 336, Slow, HIDDEN) // crossover_1_3
// @tree: #14
SERVO_TURNOUT(16, 110, 331, 414, Slow, HIDDEN) // crossover_1_4
// @tree: #19
SERVO_TURNOUT(18, 111, 320, 400, Slow, HIDDEN)
// @tree: #19
SERVO_TURNOUT(20, 112, 400, 320, Slow, HIDDEN)
// @tree: #19
SERVO_TURNOUT(21, 113, 400, 320, Slow, HIDDEN)
// @tree: #19
SERVO_TURNOUT(22, 114, 345, 400, Slow, HIDDEN)
VIRTUAL_TURNOUT(14, "Station Crossover")
VIRTUAL_TURNOUT(17, "Yard Reverse Crossover") // Yard reverse crossover
VIRTUAL_TURNOUT(19, "Rear Yard Crossover")