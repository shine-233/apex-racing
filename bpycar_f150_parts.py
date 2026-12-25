"""LaFerrari chassis, material names and scene title."""
from functools import partial
from bpycar_parts import (SampledChassis, FinishPalette, Details, Part, camera, channel,
                          embed, empty, export, path, point, save_asset, screw, strip)


class F150(SampledChassis):
    def __init__(self):
        super().__init__(28)


palette = partial(FinishPalette, 'F150')
save = partial(save_asset, 'F150', 'LaFerrari')

