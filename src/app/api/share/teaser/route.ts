export async function POST() {
  return Response.json(
    { error: "Email delivery is unavailable." },
    { status: 503 }
  );
}
