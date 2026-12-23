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

export interface ComputingThread {
  /** null identifies the top-level conversation. */
  parentId: string | null;
  toolCalls: ComputingToolCall[];
}
export interface ComputingStatus {
  /** Omitted by older producers with channel-wide activity only. */
  threads?: ComputingThread[];
  protocol: typeof COMPUTING_STATUS_PROTOCOL;
  thinking: boolean;
  toolCalls: ComputingToolCall[];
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
}: {
  thinking: boolean;
  toolCalls?: Array<{
    toolName?: string | null;
    label?: string | null;
  }>;
}): ComputingStatus => {
  const seen = new Set<string>();

  return {
    protocol: COMPUTING_STATUS_PROTOCOL,
    thinking,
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

export const serializeComputingStatus = (status: {
  thinking: boolean;
  toolCalls?: Array<{
    toolName?: string | null;
    label?: string | null;
  }>;
}) => JSON.stringify(createComputingStatus(status));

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
      threads?: unknown;
    };

    if (
      value.protocol !== COMPUTING_STATUS_PROTOCOL ||
      typeof value.thinking !== 'boolean' ||
      !Array.isArray(value.toolCalls)
    ) {
      return null;
    }

    const status: ComputingStatus = {
      protocol: COMPUTING_STATUS_PROTOCOL,
      thinking: value.thinking,
      toolCalls: readTools(value.toolCalls),
    };
    if ('threads' in value) {
      // A malformed scope cannot grant activity in unrelated threads.
      const seen = new Set<string | null>();
      status.threads = Array.isArray(value.threads)
        ? value.threads.flatMap((row): ComputingThread[] => {
            if (
              !row ||
              typeof row !== 'object' ||
              !Array.isArray(row.toolCalls)
            )
              return [];
            const { parentId } = row;
            if (
              parentId !== null &&
              (typeof parentId !== 'string' ||
                parentId.length > 60 ||
                !/^\d{1,3}(?:\.\d{3})*$/.test(parentId))
            )
              return [];
            if (seen.has(parentId)) return [];
            seen.add(parentId);
            return [{ parentId, toolCalls: readTools(row.toolCalls) }];
          })
        : [];
    }
    return status;
  } catch {
    return null;
  }
};

function readTools(rows: unknown[]): ComputingToolCall[] {
  return createComputingStatus({
    thinking: true,
    toolCalls: rows.flatMap((toolCall) => {
      if (!toolCall || typeof toolCall !== 'object') return [];
      const toolName = 'toolName' in toolCall ? toolCall.toolName : undefined;
      const label = 'label' in toolCall ? toolCall.label : undefined;
      return [
        {
          toolName: typeof toolName === 'string' ? toolName : undefined,
          label: typeof label === 'string' ? label : undefined,
        },
      ];
    }),
  }).toolCalls;
}
export { COMPUTING_STATUS_PROTOCOL };
