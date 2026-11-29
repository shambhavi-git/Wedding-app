import { item, VenueSpec } from "@/lib/server/crud";

export const { PATCH, DELETE } = item(VenueSpec, "vid");
