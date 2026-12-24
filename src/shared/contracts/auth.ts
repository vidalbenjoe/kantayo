/** Shared by browser and server, whose Supabase addresses may differ. */
export const authCookie = "kantayo-auth";

/** Admins sign in apart, so that it never disturbs a room in the same browser. */
export const adminAuthCookie = "kantayo-admin";
