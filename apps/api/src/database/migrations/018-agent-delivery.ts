import type { Kysely } from "kysely";
export const agentDeliveryMigration = {
  async up(database: Kysely<any>) {
    await database.schema.alterTable("agent_messages").addColumn("deliveryRunId", "text").execute();
  },
};
