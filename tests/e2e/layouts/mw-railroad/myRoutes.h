// =============================================================================
// DCC-Rail-Commander v1.0.0-beta.1
// This file (myRoutes.h) is managed by DCC-Rail-Commander — manual edits are preserved
// but may be reformatted on the next save. See https://dcc-ex.com for docs.
// Last saved: 2026-12-25T22:01:57.480Z
// =============================================================================
ROUTE(1, "Yard Reverse")
THROW(yard_reverse_crossover)
THROW(NY_Reverse)
CLOSE(WY_1)
DONE

ROUTE(2, "Standard Loop")
THROW(WY_1)
THROW(Reverse_Loop_Entry)
CLOSE(NY_Reverse)
DONE