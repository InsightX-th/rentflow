import { Module } from "@nestjs/common";
import { DiscoveryModule } from "@nestjs/core";
import { AiProviderController } from "./ai-provider.controller";
import { AiProviderService } from "./ai-provider.service";
import { AssistantApi } from "./assistant-api";
import { AssistantController } from "./assistant.controller";
import { AssistantTools } from "./assistant.tools";

@Module({ imports: [DiscoveryModule], controllers: [AssistantController, AiProviderController], providers: [AssistantTools, AiProviderService, AssistantApi], exports: [AssistantApi] })
export class AssistantModule {}
