import "jsr:@supabase/functions-js/edge-runtime.d.ts";

// The duplicate "Email verified successfully" email has been retired.
// Supabase Auth remains responsible for its standard verification email.
Deno.serve((_req: Request) => {
  return new Response(
    JSON.stringify({ retired: true, message: "Use Supabase Auth email verification." }),
    { status: 410, headers: { "Content-Type": "application/json" } },
  );
});
