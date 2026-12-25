from math import copysign, cos, degrees, radians, sin
import numpy as np


def solve(total, angles, radii, spans, orientation, locks=None, targets=None):
    count = len(angles)
    assert count == len(radii) == len(spans) - 1
    original = np.array(angles + spans, dtype=float)
    state = original.copy()

    def trace(data, report=False):
        heading = 0
        position = np.zeros(3)
        extras = []
        for index, (arc, radius, span) in enumerate(zip(list(data[:count]) + [0], radii + [0], data[count:]), 1):
            angle = heading + radians(arc)
            signed = copysign(radius, arc)
            position += np.array([signed * (cos(heading)-cos(angle)) + span * sin(heading),
                                  signed * (sin(heading)-sin(angle)) - span * cos(heading),
                                  radius * abs(radians(arc)) + span])
            heading = angle
            if locks and index in locks:
                extras.append(degrees(heading)-locks[index])
            if targets and index in targets:
                for dimension, value in enumerate(targets[index]):
                    if value is not None:
                        extras.append(position[dimension]-value)
            if report:
                print(index, *map(round, position), round(degrees(heading)))
        return np.r_[position-[0, 0, total], degrees(heading)-orientation, extras]

    weights = np.diag(np.r_[np.maximum(2, np.abs(original[:count])*0.099),original[count:]*.15]**2)
    for iteration in range(28):
        residual = trace(state)
        gradient = np.array([(trace(state+delta*1e-6)-residual)*1e6 for delta in np.eye(len(state))]).T
        state = original + weights @ gradient.T @ np.linalg.solve(gradient @ weights @ gradient.T,-residual+gradient @ (state-original))
    assert np.max(np.abs(trace(state, True))) < 0.005
    output = ','.join(f'[{span:.5f},{radius},{arc:.5f}]' for arc, radius, span in zip(state[:count], radii, state[count:]))
    print(output, round(float(state[-1]), 5))
