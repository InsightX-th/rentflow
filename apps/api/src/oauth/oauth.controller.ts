import { Body, Controller, Delete, Get, Header, HttpCode, Param, Post, Query, Redirect, Req } from "@nestjs/common";
import { Throttle } from "@nestjs/throttler";
import { IsIn } from "class-validator";
import type { SessionRequest } from "../auth/session.guard";
import { Public } from "../auth/public.decorator";
import type { AgentScope } from "../auth/permissions";
import { PrismaService } from "../prisma/prisma.service";
import { mcpUrl, OAuthService, publicOrigin, SCOPES } from "./oauth.service";

/** Served without the /api prefix: MCP clients look for these at the root of the address they were given. */
export const OAUTH_PATHS = [
  ".well-known/oauth-protected-resource", ".well-known/oauth-protected-resource/mcp", ".well-known/oauth-authorization-server",
  "oauth/register", "oauth/authorize", "oauth/token", "oauth/revoke",
];

const resourceMetadata = () => ({
  resource: mcpUrl(), resource_name: "RentFlow", authorization_servers: [publicOrigin()],
  scopes_supported: SCOPES, bearer_methods_supported: ["header"],
});

/** The OAuth 2.1 authorization server MCP clients sign in with: discovery, registration, the consent hand-off and tokens. */
@Public()
@Controller()
export class OAuthController {
  constructor(private readonly oauth: OAuthService) {}

  @Get(".well-known/oauth-protected-resource")
  resource() {
    return resourceMetadata();
  }

  @Get(".well-known/oauth-protected-resource/mcp")
  resourceForMcp() {
    return resourceMetadata();
  }

  @Get(".well-known/oauth-authorization-server")
  server() {
    const origin = publicOrigin();
    return {
      issuer: origin, authorization_endpoint: `${origin}/oauth/authorize`, token_endpoint: `${origin}/oauth/token`,
      registration_endpoint: `${origin}/oauth/register`, revocation_endpoint: `${origin}/oauth/revoke`,
      response_types_supported: ["code"], grant_types_supported: ["authorization_code", "refresh_token"],
      code_challenge_methods_supported: ["S256"], token_endpoint_auth_methods_supported: ["none"],
      revocation_endpoint_auth_methods_supported: ["none"], scopes_supported: SCOPES,
      authorization_response_iss_parameter_supported: true,
    };
  }

  @Post("oauth/register")
  @Throttle({ default: { ttl: 60_000, limit: 10 } })
  register(@Body() body: Record<string, unknown>) {
    return this.oauth.register(body ?? {});
  }

  @Get("oauth/authorize")
  @Throttle({ default: { ttl: 60_000, limit: 30 } })
  @Redirect()
  async authorize(@Query() query: Record<string, unknown>) {
    return { url: await this.oauth.authorize(query), statusCode: 302 };
  }

  @Post("oauth/token")
  @HttpCode(200)
  @Header("Cache-Control", "no-store")
  @Throttle({ default: { ttl: 60_000, limit: 30 } })
  token(@Body() body: Record<string, unknown>) {
    return this.oauth.token(body ?? {});
  }

  @Post("oauth/revoke")
  @HttpCode(200)
  @Throttle({ default: { ttl: 60_000, limit: 30 } })
  revoke(@Body() body: Record<string, unknown>) {
    return this.oauth.revoke(body ?? {});
  }
}

class ApproveDto {
  @IsIn(SCOPES) scope!: AgentScope;
}

/** The signed-in person's side: the consent page and the list of apps they connected. Under "me", so no app token can reach it. */
@Controller("me")
export class ConnectedAppsController {
  constructor(private readonly oauth: OAuthService, private readonly db: PrismaService) {}

  @Get("oauth/requests/:id")
  request(@Param("id") id: string) {
    return this.oauth.pending(id);
  }

  @Post("oauth/requests/:id/approve")
  @HttpCode(200)
  async approve(@Param("id") id: string, @Body() { scope }: ApproveDto, @Req() req: SessionRequest) {
    const { clientName } = await this.oauth.pending(id);
    const result = await this.oauth.approve(id, req.user.id, scope);
    await this.db.activityLog.create({ data: { userId: req.user.id, action: "CREATE", entity: "oauth_app", detail: { name: clientName, scope } } });
    return result;
  }

  @Post("oauth/requests/:id/deny")
  @HttpCode(200)
  deny(@Param("id") id: string) {
    return this.oauth.deny(id);
  }

  @Get("apps")
  apps(@Req() req: SessionRequest) {
    return this.oauth.apps(req.user.id);
  }

  @Delete("apps/:id")
  async disconnect(@Param("id") id: string, @Req() req: SessionRequest) {
    const result = await this.oauth.disconnect(id, req.user.id);
    await this.db.activityLog.create({ data: { userId: req.user.id, action: "DELETE", entity: "oauth_app", entityId: id } });
    return result;
  }
}
