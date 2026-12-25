# Fixed-step battery thermal integration

energy.js now advances ERS and EV pack temperature through a deterministic
240 Hz internal thermal slice. Each slice freezes the current cooling
coefficient and uses the exact linear reservoir response. The additional hot
pack coefficient remains active above 40 C and saturates at one above 45 C.

The original 26 C ambient, 0.17 hybrid cooling scale, and pack capacities are
unchanged. Zero, negative, and missing steps leave the thermal state alone.
