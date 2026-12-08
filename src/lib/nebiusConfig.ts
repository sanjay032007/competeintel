export type ModelRole = "advisor" | "verifier";
export type ToolCallMode = "native" | "json";

/**
 * Retrieves the ordered list of model IDs for a specific role (advisor or verifier)
 * from environment variables. Fails loudly with a clear message if the role
 * is not configured.
 */
export function getModelsForRole(role: ModelRole): string[] {
  const envVar = role === "advisor" ? "ADVISOR_MODEL" : "VERIFIER_MODEL";
  const raw = process.env[envVar]?.trim();
  if (!raw) {
    throw new Error(
      `Nebius model role '${role}' is not configured. Please set the ${envVar} environment variable with a comma-separated list of model IDs.`
    );
  }
  const models = raw
    .split(",")
    .map((m) => m.trim())
    .filter(Boolean);

  if (models.length === 0) {
    throw new Error(
      `Nebius model role '${role}' has an empty model list in ${envVar}. Please provide at least one valid model ID.`
    );
  }
  return models;
}

/**
 * Retrieves the tool calling mode from environment variables.
 * Defaults to "native". Can be set to "json" for models where native tool calling is unreliable.
 */
export function getToolCallMode(): ToolCallMode {
  const mode = process.env.TOOL_CALL_MODE?.trim().toLowerCase();
  return mode === "json" ? "json" : "native";
}
