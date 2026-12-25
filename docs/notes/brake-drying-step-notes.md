# Fixed-step brake drying cycle

The disc drying timer now counts the overlap between the current physics
interval and the active end of each drying period. Full periods are counted in
one pass, so a reset or an unusually large fixed-step catch-up cannot discard
drying work. The stored timer remains normalized to one period. Non-positive
steps leave it unchanged.
