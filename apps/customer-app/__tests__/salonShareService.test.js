jest.mock("../src/services/shareService", () => ({
  shareSalon: jest.fn(() => Promise.resolve()),
}));

import { shareSalon } from "../src/services/shareService";
import {
  buildSalonShareUrl,
  createSalonSharePayload,
  shareSalonProfile,
} from "../src/services/salonShareService";

describe("salonShareService", () => {
  const salon = { publicId: "SAL-000123", name: "Royal Salon" };

  beforeEach(() => {
    process.env.EXPO_PUBLIC_SHARE_BASE_URL = "https://hairxsalon.com";
    jest.clearAllMocks();
  });

  test("creates the public HTTPS salon URL instead of sharing an internal ID", () => {
    expect(buildSalonShareUrl(salon)).toBe("https://hairxsalon.com/salon/SAL-000123");
    expect(buildSalonShareUrl({ _id: "64f000000000000000000001" })).toBeNull();
  });

  test("builds a complete share message", () => {
    expect(createSalonSharePayload({
      salon,
      address: "Patia, Bhubaneswar, Odisha",
      rating: 4.8,
      reviewCount: 12,
    }).message).toContain("https://hairxsalon.com/salon/SAL-000123");
  });

  test("opens the native share sheet with the generated payload", async () => {
    await shareSalonProfile({ salon, address: "Patia", rating: 4.8, reviewCount: 12 });
    expect(shareSalon).toHaveBeenCalledWith(expect.objectContaining({
      title: "Royal Salon",
      message: expect.stringContaining("SAL-000123"),
    }));
  });
});
