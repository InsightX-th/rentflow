import { Module } from "@nestjs/common";
import { AssistantModule } from "../assistant/assistant.module";
import { AuthModule } from "../auth/auth.module";
import { McpController } from "./mcp.controller";
import { ConnectedAppsController, OAuthController } from "./oauth.controller";
import { OAuthService } from "./oauth.service";

@Module({ imports: [AuthModule, AssistantModule], controllers: [OAuthController, ConnectedAppsController, McpController], providers: [OAuthService] })
export class OAuthModule {}
