import { type } from "arktype";

// Shared by campaigns and emails, so a code typed on a campaign can match the
// same code on an email.
export const utmCode = type("1 <= string <= 500");
