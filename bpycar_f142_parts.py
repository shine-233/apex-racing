"""458 Italia chassis, material names and scene title."""
from functools import partial
from bpycar_parts import (SampledChassis, FinishPalette, Details, Part, camera, channel,
                          embed, empty, export, path, point, save_asset, screw, strip)


class F142(SampledChassis):
    def __init__(self):
        super().__init__(34)


palette = partial(FinishPalette, 'F142')
save = partial(save_asset, 'F142', '458 Italia')
