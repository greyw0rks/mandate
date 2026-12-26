import {
  MandateClient,
  type AgentBudget,
  type ChargeResult,
  type CreateAgentInput,
} from "@mandate/sdk";

export interface MandateAgentOptions {
  client: MandateClient;
  agentId: string;
}

export interface BudgetCheck {
  allowed: boolean;
  amount: number;
  budget: number;
  spent: number;
  remaining: number;
  reason?: string;
}

export interface AgentPurchaseInput {
  amount: number;
  merchantId?: string;
  description?: string;
}

/**
 * Thin, explicit wrapper around a delegated MANDATE agent.
 *
 * Budget enforcement is performed by the Soroban contract on `purchase`.
 * `checkBudget` is an advisory pre-flight check for planning and UX only.
 */
export class MandateAgent {
  readonly agentId: string;
  private readonly client: MandateClient;

  constructor(options: MandateAgentOptions) {
    if (!options.agentId?.trim()) throw new Error("MandateAgent requires an agentId.");
    this.client = options.client;
    this.agentId = options.agentId;
  }

  budget(): Promise<AgentBudget> {
    return this.client.getAgentBudget(this.agentId);
  }

  async checkBudget(amount: number): Promise<BudgetCheck> {
    const snapshot = await this.budget();
    if (!Number.isFinite(amount) || amount <= 0) {
      return {
        allowed: false,
        amount,
        budget: snapshot.budget,
        spent: snapshot.spent,
        remaining: snapshot.remaining,
        reason: "Amount must be a positive number of USDC.",
      };
    }
    if (amount > snapshot.remaining) {
      return {
        allowed: false,
        amount,
        budget: snapshot.budget,
        spent: snapshot.spent,
        remaining: snapshot.remaining,
        reason: `Purchase of ${amount} USDC exceeds the ${snapshot.remaining} USDC remaining budget.`,
      };
    }
    return {
      allowed: true,
      amount,
      budget: snapshot.budget,
      spent: snapshot.spent,
      remaining: snapshot.remaining,
    };
  }

  purchase(input: AgentPurchaseInput): Promise<ChargeResult> {
    return this.client.agentPurchase(this.agentId, input);
  }

  async purchaseWithinBudget(input: AgentPurchaseInput): Promise<ChargeResult> {
    const check = await this.checkBudget(input.amount);
    if (!check.allowed) {
      return {
        ok: false,
        status: "declined",
        code: "agent_budget",
        title: "Agent budget exceeded",
        reason: check.reason ?? "The requested purchase exceeds the delegated budget.",
        balanceAfter: 0,
        merchantBalanceAfter: 0,
        budgetRemainingAfter: check.remaining,
      };
    }
    return this.purchase(input);
  }

  approve(activityId: string): Promise<ChargeResult> {
    return this.client.approveAgentActivity(this.agentId, activityId);
  }

  decline(activityId: string) {
    return this.client.declineAgentActivity(this.agentId, activityId);
  }

  revoke() {
    return this.client.revokeAgent(this.agentId);
  }

  static async provision(
    client: MandateClient,
    input: CreateAgentInput,
  ): Promise<{ agentId: string; agent: MandateAgent; result: Awaited<ReturnType<MandateClient["createAgent"]>> }> {
    const result = await client.createAgent(input);
    const record = result.agent as { id?: unknown };
    if (typeof record.id !== "string" || !record.id) {
      throw new Error("MANDATE did not return an agent identifier.");
    }
    return {
      agentId: record.id,
      agent: new MandateAgent({ client, agentId: record.id }),
      result,
    };
  }
}

export function createMandateAgent(
  client: MandateClient,
  options: { agentId: string },
): MandateAgent {
  return new MandateAgent({ client, agentId: options.agentId });
}

export function provisionMandateAgent(client: MandateClient, input: CreateAgentInput) {
  return MandateAgent.provision(client, input);
}
