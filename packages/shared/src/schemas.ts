import { z } from 'zod';

export const KycCaseInputSchema = z.object({
  caseId: z.string().min(1),
  clientId: z.string().min(1),
  requestedBy: z.string().min(1),
  reason: z.enum(['ANNUAL_REFRESH', 'TRIGGER_EVENT', 'TRANSFER_IN']),
});

export const HumanDecisionSchema = z.object({
  taskId: z.string().min(1),
  caseId: z.string().min(1),
  verdict: z.enum(['APPROVE', 'APPROVE_WITH_EDITS', 'REJECT']),
  rationale: z.string().min(3, 'Rationale must be at least 3 characters'),
  edits: z
    .object({
      legalName: z.string().optional(),
      address: z
        .object({
          line1: z.string(),
          city: z.string(),
          postalCode: z.string(),
          country: z.string(),
        })
        .partial()
        .optional(),
    })
    .partial()
    .optional(),
  decidedBy: z.string().min(1),
  decidedAt: z.string().datetime(),
});

export type HumanDecisionInput = z.infer<typeof HumanDecisionSchema>;

export const HUMAN_FORM_SCHEMA = {
  $schema: 'http://json-schema.org/draft-07/schema#',
  type: 'object',
  required: ['verdict', 'rationale', 'decidedBy'],
  properties: {
    verdict: {
      type: 'string',
      enum: ['APPROVE', 'APPROVE_WITH_EDITS', 'REJECT'],
      title: 'Decision',
    },
    rationale: {
      type: 'string',
      title: 'Rationale',
      minLength: 3,
    },
    decidedBy: {
      type: 'string',
      title: 'Reviewer (email or initials)',
    },
    edits: {
      type: 'object',
      title: 'Edits (only for APPROVE_WITH_EDITS)',
      properties: {
        legalName: { type: 'string', title: 'Legal name' },
        address: {
          type: 'object',
          properties: {
            line1: { type: 'string', title: 'Address line 1' },
            city: { type: 'string', title: 'City' },
            postalCode: { type: 'string', title: 'Postal code' },
            country: { type: 'string', title: 'Country' },
          },
        },
      },
    },
  },
};
