"""Deterministic seeded random number utilities for floor plan generation."""

from __future__ import annotations

import random
from typing import TypeVar

T = TypeVar("T")


class SeededRNG:
    """Wrapper around Python's Mersenne Twister for reproducible layout choices."""

    def __init__(self, seed: int) -> None:
        """Initialize the generator with an integer seed."""
        self.seed = seed
        self._rng = random.Random(seed)

    def random(self) -> float:
        """Return a random float in [0.0, 1.0)."""
        return self._rng.random()

    def uniform(self, low: float, high: float) -> float:
        """Return a random float in [low, high]."""
        return self._rng.uniform(low, high)

    def choice(self, items: list[T] | tuple[T, ...]) -> T:
        """Return a randomly chosen element from a non-empty sequence."""
        return self._rng.choice(items)

    def shuffle(self, items: list[T]) -> list[T]:
        """Shuffle a list in place and return it."""
        self._rng.shuffle(items)
        return items

    def random_weights(self, count: int) -> list[float]:
        """Generate normalized positive weights with moderate variation."""
        if count <= 0:
            return []
        weights = [0.82 + self.random() * 0.36 for _ in range(count)]
        total = sum(weights)
        return [w / total for w in weights]

    def split_sizes(self, total_length: float, weights: list[float]) -> list[float]:
        """Split total_length proportionally to normalized weights."""
        if not weights:
            return []
        sizes: list[float] = []
        consumed = 0.0
        for idx, weight in enumerate(weights):
            if idx == len(weights) - 1:
                sizes.append(total_length - consumed)
            else:
                part = total_length * weight
                sizes.append(part)
                consumed += part
        return sizes

    def split_sizes_with_minimum(
        self,
        total_length: float,
        minimums: list[float],
    ) -> list[float]:
        """Split total_length across segments while honoring per-segment minimums when possible."""
        if not minimums:
            return []
        minimum_total = sum(minimums)
        if minimum_total > total_length:
            return self.split_sizes(total_length, self.random_weights(len(minimums)))
        extra = total_length - minimum_total
        extra_weights = self.random_weights(len(minimums))
        sizes: list[float] = []
        consumed = 0.0
        for idx, minimum in enumerate(minimums):
            if idx == len(minimums) - 1:
                sizes.append(total_length - consumed)
            else:
                part = minimum + extra * extra_weights[idx]
                sizes.append(part)
                consumed += part
        return sizes
