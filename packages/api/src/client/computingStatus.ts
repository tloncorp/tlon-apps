const COMPUTING_STATUS_PROTOCOL = 'tlon.computing-status.v1' as const;

const TOOL_LABELS: Record<string, string> = {
  exec: 'Running a command',
  read: 'Reading files',
  web_fetch: 'Checking the web',
};

export interface ComputingToolCall {
  toolName: string;
  label: string;
}

export interface ComputingStatus {
  protocol: typeof COMPUTING_STATUS_PROTOCOL;
  thinking: boolean;
  toolCalls: ComputingToolCall[];
  /** Replaceable plain text for a single pending DM. Never a chat post. */
  replyPreview?: { id: string; request?: string; text: string };
}

function parseReplyPreview(value: unknown): ComputingStatus['replyPreview'] {
  if (
    value &&
    typeof value === 'object' &&
    'id' in value &&
    typeof value.id === 'string' &&
    value.id.length <= 128 &&
    value.id.trim() &&
    'text' in value &&
    typeof value.text === 'string' &&
    value.text.length <= 4096 &&
    value.text.trim()
  ) {
    const request = 'request' in value ? value.request : undefined;
    if (
      request !== undefined &&
      (typeof request !== 'string' || request.length > 128 || !request.trim())
    )
      return;
    return { id: value.id, ...(request ? { request } : {}), text: value.text };
  }
}

export const formatComputingToolCallLabel = (toolName?: string | null) => {
  if (!toolName) {
    return 'Using a tool';
  }

  return TOOL_LABELS[toolName] ?? `Using ${toolName.replaceAll('_', ' ')}`;
};

export const createComputingStatus = ({
  thinking,
  toolCalls = [],
  replyPreview,
}: {
  thinking: boolean;
  replyPreview?: ComputingStatus['replyPreview'];
  toolCalls?: Array<{
    toolName?: string | null;
    label?: string | null;
  }>;
}): ComputingStatus => {
  const seen = new Set<string>();
  const preview = thinking ? parseReplyPreview(replyPreview) : undefined;

  return {
    protocol: COMPUTING_STATUS_PROTOCOL,
    thinking,
    ...(preview ? { replyPreview: preview } : {}),
    toolCalls: toolCalls.flatMap((toolCall) => {
      const toolName = toolCall.toolName?.trim();
      if (!toolName || seen.has(toolName)) {
        return [];
      }

      seen.add(toolName);
      return [
        {
          toolName,
          label:
            toolCall.label?.trim() || formatComputingToolCallLabel(toolName),
        },
      ];
    }),
  };
};

export const getComputingStatusText = (
  status: Pick<ComputingStatus, 'thinking' | 'toolCalls'>
) => {
  if (status.toolCalls.length === 1) {
    return status.toolCalls[0].label;
  }

  if (status.toolCalls.length > 1) {
    return 'Using tools...';
  }

  return status.thinking ? 'Thinking...' : null;
};

export const serializeComputingStatus = (
  status: Parameters<typeof createComputingStatus>[0]
) => JSON.stringify(createComputingStatus(status));

export const parseComputingStatus = (
  blob: string | null | undefined
): ComputingStatus | null => {
  if (!blob) {
    return null;
  }

  try {
    const value = JSON.parse(blob) as {
      protocol?: unknown;
      thinking?: unknown;
      toolCalls?: unknown;
      replyPreview?: unknown;
    };

    if (
      value.protocol !== COMPUTING_STATUS_PROTOCOL ||
      typeof value.thinking !== 'boolean' ||
      !Array.isArray(value.toolCalls)
    ) {
      return null;
    }

    return createComputingStatus({
      thinking: value.thinking,
      replyPreview: parseReplyPreview(value.replyPreview),
      toolCalls: value.toolCalls.flatMap((toolCall) => {
        if (!toolCall || typeof toolCall !== 'object') {
          return [];
        }

        const toolName = 'toolName' in toolCall ? toolCall.toolName : undefined;
        const label = 'label' in toolCall ? toolCall.label : undefined;

        return [
          {
            toolName: typeof toolName === 'string' ? toolName : undefined,
            label: typeof label === 'string' ? label : undefined,
          },
        ];
      }),
    });
  } catch {
    return null;
  }
};

export { COMPUTING_STATUS_PROTOCOL };
