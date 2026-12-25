"""963 chassis, material names and scene title."""
from functools import partial
from bpycar_parts import (SampledChassis, FinishPalette, Details, Part, camera, channel,
                          embed, empty, export, path, point, save_asset, screw, strip)


class P963(SampledChassis):
    def __init__(self):
        super().__init__(7)


palette = partial(FinishPalette, 'P963')
save = partial(save_asset, 'P963', '963')

