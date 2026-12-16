import { Module } from "@nestjs/common";
import { AiProviderController } from "./ai-provider.controller";
import { AiProviderService } from "./ai-provider.service";
import { AssistantController } from "./assistant.controller";
import { AssistantTools } from "./assistant.tools";

@Module({ controllers: [AssistantController, AiProviderController], providers: [AssistantTools, AiProviderService] })
export class AssistantModule {}
