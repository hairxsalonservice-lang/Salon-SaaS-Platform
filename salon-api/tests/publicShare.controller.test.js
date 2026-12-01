const {
  PUBLIC_SALON_ID,
  escapeHtml,
  getShareBaseUrl,
  getRequestShareBaseUrl,
  renderSalonPage,
} = require("../src/controllers/publicShare.controller");

describe("public salon share page helpers", () => {
  const originalBaseUrl = process.env.PUBLIC_SHARE_BASE_URL;

  afterEach(() => {
    if (originalBaseUrl === undefined) delete process.env.PUBLIC_SHARE_BASE_URL;
    else process.env.PUBLIC_SHARE_BASE_URL = originalBaseUrl;
  });

  test("accepts only externally safe salon public IDs", () => {
    expect(PUBLIC_SALON_ID.test("SAL-000123")).toBe(true);
    expect(PUBLIC_SALON_ID.test("64f000000000000000000001")).toBe(false);
    expect(PUBLIC_SALON_ID.test("BRN-000123")).toBe(false);
  });

  test("escapes metadata and visible page content", () => {
    expect(escapeHtml('<script>alert("x")</script>')).toBe("&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;");
  });

  test("uses the configured canonical HTTPS share base URL", () => {
    process.env.PUBLIC_SHARE_BASE_URL = "https://share.example.com/";
    expect(getShareBaseUrl()).toBe("https://share.example.com");
  });

  test("uses the request host locally when no share domain is configured", () => {
    delete process.env.PUBLIC_SHARE_BASE_URL;
    expect(getRequestShareBaseUrl({ protocol: "http", get: () => "localhost:6969" }))
      .toBe("http://localhost:6969");
  });

  test("renders per-salon Open Graph metadata and uses a fallback image", () => {
    process.env.PUBLIC_SHARE_BASE_URL = "https://share.example.com";
    const html = renderSalonPage({
      salon: { publicId: "SAL-000123", name: "A < B Salon", description: "A lovely place", images: [] },
      branches: [{ address: { city: "Bhubaneswar", state: "Odisha" } }],
      services: [],
      rating: { average: 4.8, count: 12 },
    });

    expect(html).toContain('property="og:url" content="https://share.example.com/salon/SAL-000123"');
    expect(html).toContain('property="og:image" content="https://share.example.com/share-assets/salon-fallback.png"');
    expect(html).toContain("A &lt; B Salon");
    expect(html).toContain("Rating 4.8/5");
  });
});
