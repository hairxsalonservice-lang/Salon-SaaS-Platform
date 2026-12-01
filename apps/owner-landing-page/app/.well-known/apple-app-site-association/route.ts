import { NextResponse } from "next/server";

export async function GET() {
  const teamId = process.env.APPLE_TEAM_ID || "TEAM_ID_HERE";
  const appId = `${teamId}.com.hairxsalon.app`;

  return NextResponse.json(
    {
      applinks: {
        apps: [],
        details: [
          {
            appID: appId,
            appIDs: [appId],
            components: [
              {
                "/": "/salon/*",
                comment: "Open shared HairX salon profiles directly in the app",
              },
            ],
            paths: ["/salon/*"],
          },
        ],
      },
    },
    {
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "public, max-age=3600",
      },
    }
  );
}
