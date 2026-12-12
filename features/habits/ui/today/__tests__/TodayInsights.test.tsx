import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { TodayInsights } from "../TodayInsights";

afterEach(() => {
  cleanup();
});

describe("TodayInsights", () => {
  it("uses the singular unit for a one-day streak", () => {
    // Given/When: the longest active streak is exactly one day
    render(<TodayInsights longest={1} topHabit={null} last14={[]} />);
    // Then: the tile reads "1 day", not "1 days"
    const tile = screen.getByText("Longest active streak").parentElement!;
    expect(tile.textContent).toContain("1 day");
    expect(tile.textContent).not.toContain("1 days");
  });

  it("uses the plural unit for longer streaks", () => {
    // Given/When: a five-day streak
    render(<TodayInsights longest={5} topHabit={null} last14={[]} />);
    // Then: the tile reads "5 days"
    expect(screen.getByText("Longest active streak").parentElement!.textContent).toContain("5 days");
  });
});
