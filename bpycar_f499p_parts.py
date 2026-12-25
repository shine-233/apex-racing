"""499P chassis, material names and scene title."""
from functools import partial
from bpycar_parts import (SampledChassis, FinishPalette, Details, Part, camera, channel,
                          embed, empty, export, path, point, save_asset, screw, strip)


class F499P(SampledChassis):
    def __init__(self):
        super().__init__(6)


palette = partial(FinishPalette, 'F499P')
save = partial(save_asset, 'F499P', '499P')

