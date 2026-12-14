export class AiError extends Error {
  readonly code: string;

  constructor(message: string, code = "AI_ERROR") {
    super(message);
    this.name = new.target.name;
    this.code = code;
  }
}

export class AiConfigurationError extends AiError {
  constructor(message: string) {
    super(message, "AI_CONFIGURATION_ERROR");
  }
}

export class AiAuthenticationError extends AiError {
  constructor(message: string) {
    super(message, "AI_AUTHENTICATION_ERROR");
  }
}

export class AiNetworkError extends AiError {
  constructor(message: string) {
    super(message, "AI_NETWORK_ERROR");
  }
}

export class AiResponseError extends AiError {
  constructor(message: string, code = "AI_RESPONSE_ERROR") {
    super(message, code);
  }
}
