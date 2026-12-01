import * as api from '@tloncorp/api';
import * as store from '@tloncorp/shared';
import { AnalyticsEvent, createDevLogger, trackEvent } from '@tloncorp/shared';
import * as db from '@tloncorp/shared/db';
import { getRandomId } from '@tloncorp/shared/logic';
import {
  cloneElement,
  forwardRef,
  isValidElement,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Alert } from 'react-native';
import { View, YStack } from 'tamagui';

import useGroupSearch from '../../hooks/useGroupSearch';
import { AGENT_SHIP_OVERRIDE } from '../../lib/envVars';
import { useFeatureFlag } from '../../lib/featureFlags';
import { useRootNavigation } from '../../navigation/utils';
import {
  Action,
  ActionSheet,
  Button,
  ContactBook,
  GroupPreviewAction,
  GroupPreviewPane,
  ListItem,
  LoadingSpinner,
  Text,
  TextInput,
  capitalize,
  useIsWindowNarrow,
} from '../../ui';
import { useSheetBottomInset } from '../../ui/hooks/useSheetBottomInset';
import { GroupTitleInputSheet } from '../groups/GroupTitleInputSheet';
import {
  GroupType,
  GroupTypeSelectionSheet,
} from '../groups/GroupTypeSelectionSheet';

type ChatType = 'dm' | 'group' | 'agent' | 'project' | 'joinGroup';
type Step =
  | 'initial'
  | 'selectType'
  | 'selectGroupType'
  | 'setGroupTitle'
  | 'setProjectTitle'
  | `create${Capitalize<ChatType>}`;

export type CreateChatParams =
  | { type: 'dm'; contactId: string }
  | { type: 'agent' }
  | { type: 'project'; title: string }
  | {
      type: 'group';
      contactIds: string[];
      templateId?: store.GroupTemplateId;
      title?: string;
    };

export type CreateChatSheetMethods = {
  open: () => void;
  close: () => void;
};

const logger = createDevLogger('CreateChatSheet', true);

function createTypeActions(
  onSelectType: (type: ChatType) => void,
  hasAgent: boolean,
  isWindowNarrow: boolean,
  projectsEnabled: boolean
): Action[] {
  // A workspace is what this flow is for on mobile, so it leads, and the bare
  // group option is dropped there: every group onboarding cares about comes
  // with the bot in it. Desktop keeps it — this sheet is shared with
  // HomeSidebar and MessagesSidebar, which this work leaves alone.
  const actions: Action[] = [];

  if (hasAgent) {
    actions.push({
      title: CHAT_TYPE_CONFIG.agent.actionTitle,
      description: CHAT_TYPE_CONFIG.agent.actionDescription,
      action: () => onSelectType('agent'),
      startIcon: <ListItem.SystemIcon icon="SmushStar" />,
    });
  }

  // A project always has the bot in it, so it needs one as New Workspace does.
  if (hasAgent && projectsEnabled) {
    actions.push({
      title: CHAT_TYPE_CONFIG.project.actionTitle,
      description: CHAT_TYPE_CONFIG.project.actionDescription,
      action: () => onSelectType('project'),
      startIcon: <ListItem.SystemIcon icon="RightSidebar" />,
      testID: 'CreateProjectAction',
    });
  }

  actions.push({
    title: CHAT_TYPE_CONFIG.dm.actionTitle,
    description: CHAT_TYPE_CONFIG.dm.actionDescription,
    action: () => onSelectType('dm'),
    startIcon: <ListItem.SystemIcon icon="Send" />,
  });

  // Without an agent there is no New Workspace, so the ordinary group action
  // is the only way to create a group on mobile and has to stay.
  if (!isWindowNarrow || !hasAgent) {
    actions.push({
      title: CHAT_TYPE_CONFIG.group.actionTitle,
      description: CHAT_TYPE_CONFIG.group.actionDescription,
      action: () => onSelectType('group'),
      startIcon: <ListItem.SystemIcon icon="Channel" />,
    });
  }

  return actions;
}

const CHAT_TYPE_CONFIG = {
  dm: {
    title: 'New Message',
    subtitle: 'Select a contact to chat with',
    actionTitle: 'New Message',
    actionDescription: 'Create a private chat with one other person',
  },
  group: {
    title: 'New workspace',
    subtitle: 'Select contacts to invite',
    actionTitle: 'New custom workspace',
    actionDescription: 'Create a customizable workspace',
  },
  agent: {
    title: 'New Workspace',
    subtitle: '',
    actionTitle: 'New Workspace',
    actionDescription: 'Start a new chat with your Tlonbot',
  },
  project: {
    title: 'Name your project',
    subtitle: 'It starts with you and Tlonbot. You can invite people later.',
    actionTitle: 'New project',
    actionDescription: 'One main chat, the rest in a side panel',
  },
  joinGroup: {
    title: 'Join a workspace',
    subtitle: 'Join a workspace with a code (reference)',
    actionTitle: 'Join a workspace with a code (reference)',
    actionDescription: 'Join with a code (reference)',
  },
} as const;

interface CreateChatFormContentProps {
  chatType: 'dm' | 'group';
  isCreating: boolean;
  onSelectDmContact: (contactId: string) => void;
  onSelectedChange: (contactIds: string[]) => void;
  onCreateGroup: () => void;
  onScrollChange?: (scrolling: boolean) => void;
}

interface JoinGroupByIdPaneProps {
  open: boolean;
  close: () => void;
}

const JoinGroupByIdPane = ({ open, close }: JoinGroupByIdPaneProps) => {
  const [groupCode, setGroupCode] = useState('');
  const { isCodeValid, state, actions } = useGroupSearch(groupCode);

  const { resetSearch } = actions;

  // the sheet stays mounted after first open, so clear stale search results
  // when it closes
  useEffect(() => {
    if (!open) {
      setGroupCode('');
      resetSearch();
    }
  }, [open, resetSearch]);

  const handleActionComplete = useCallback(
    (action: GroupPreviewAction, group: db.Group) => {
      actions.handleGroupAction(action, group);
      setGroupCode('');
      close();
    },
    [close, actions]
  );

  return (
    <YStack gap="$m">
      {state.isSearching && isCodeValid ? (
        <View
          flex={1}
          justifyContent="center"
          borderColor="$border"
          borderWidth={1}
          borderRadius="$l"
        >
          {state.group && !state.isLoading && !state.isError ? (
            <GroupPreviewPane
              group={state.group}
              onActionComplete={handleActionComplete}
            />
          ) : state.isLoading ? (
            <View
              flex={1}
              justifyContent="center"
              alignItems="center"
              padding="$l"
            >
              <LoadingSpinner />
            </View>
          ) : state.isError ? (
            <View
              flex={1}
              justifyContent="center"
              alignItems="center"
              padding="$l"
            >
              <Text>Workspace not found</Text>
            </View>
          ) : (
            <View
              flex={1}
              justifyContent="center"
              alignItems="center"
              padding="$l"
            >
              <Text>Workspace not found</Text>
            </View>
          )}
        </View>
      ) : (
        <TextInput
          accent={
            groupCode ? (isCodeValid ? 'positive' : 'negative') : undefined
          }
          placeholder="Enter workspace code"
          onChangeText={setGroupCode}
          value={groupCode}
          spellCheck={false}
          autoCorrect={false}
          autoCapitalize="none"
          rightControls={
            <TextInput.InnerButton
              label={groupCode !== '' ? 'Go' : 'Close'}
              onPress={groupCode && isCodeValid ? actions.startSearch : close}
            />
          }
        />
      )}
    </YStack>
  );
};

const JoinGroupFormContent = ({
  chatType,
  open,
  close,
}: {
  chatType: ChatType;
  open: boolean;
  close: () => void;
}) => {
  const { title, subtitle } = CHAT_TYPE_CONFIG[chatType];
  const bottom = useSheetBottomInset();

  return (
    <YStack flex={1} gap="$l" paddingBottom={bottom}>
      <ActionSheet.SimpleHeader title={title} subtitle={subtitle} />
      <ActionSheet.ContentBlock>
        <JoinGroupByIdPane open={open} close={close} />
      </ActionSheet.ContentBlock>
    </YStack>
  );
};

const CreateChatFormContent = ({
  chatType,
  isCreating,
  onSelectDmContact,
  onSelectedChange,
  onCreateGroup,
  onScrollChange,
}: CreateChatFormContentProps) => {
  const { title, subtitle } = CHAT_TYPE_CONFIG[chatType];
  const bottom = useSheetBottomInset();
  const isWindowNarrow = useIsWindowNarrow();
  const isGroup = chatType === 'group';
  const disabledIds = store.useGroupsNegotiationClashes({ enabled: isGroup });

  return (
    <YStack flex={1} gap="$l" paddingBottom={bottom}>
      <ActionSheet.SimpleHeader
        title={title}
        subtitle={subtitle}
        alignWithAvatars={isWindowNarrow}
      />
      <YStack flex={1} gap="$l" $sm={{ paddingHorizontal: '$xl' }}>
        <ContactBook
          searchable
          multiSelect={chatType === 'group'}
          appearance={isWindowNarrow ? 'plain' : 'block'}
          searchPlaceholder="Filter by nickname or id"
          autoFocus={!isWindowNarrow}
          onSelect={onSelectDmContact}
          onSelectedChange={onSelectedChange}
          onScrollChange={(scrolling) => {
            onScrollChange?.(scrolling);
          }}
          maxHeight={isWindowNarrow ? undefined : 500}
          disabledIds={isGroup ? disabledIds : undefined}
          disabledReason="App version mismatch"
        />
        {chatType === 'group' && (
          <Button
            preset="primary"
            marginTop="$l"
            onPress={onCreateGroup}
            loading={isCreating}
            label={isCreating ? '' : 'Create workspace'}
            centered
          />
        )}
      </YStack>
    </YStack>
  );
};

export const CreateChatSheet = forwardRef(function CreateChatSheet(
  {
    defaultOpen,
    trigger,
  }: {
    defaultOpen?: boolean;
    trigger?: React.ReactNode;
  },
  ref: React.Ref<CreateChatSheetMethods>
) {
  const { isCreatingChat, createChatError, createChat } = useCreateChat();

  useEffect(() => {
    if (createChatError) {
      Alert.alert('Error creating chat', createChatError);
      logger.trackError('Error creating chat', new Error(createChatError));
    }
  }, [createChatError]);

  const [step, setStep] = useState<Step>(
    defaultOpen ? 'selectType' : 'initial'
  );
  const [selectedTemplateId, setSelectedTemplateId] = useState<
    store.GroupTemplateId | undefined
  >(undefined);
  const [groupTitle, setGroupTitle] = useState<string | undefined>(undefined);
  const submitInFlightRef = useRef(false);
  const isWindowNarrow = useIsWindowNarrow();

  const open = useCallback(() => {
    if (step === 'initial') {
      trackEvent(AnalyticsEvent.CreateMenuOpened);
      setStep('selectType');
    }
  }, [step]);

  const handleOpenChange = useCallback(
    (open: boolean) => {
      if (!open && submitInFlightRef.current) return;
      if (!open) {
        setStep('initial');
        setSelectedTemplateId(undefined);
        setGroupTitle(undefined);
        setSelectedContactIds([]);
      } else if (step === 'initial') {
        setStep('selectType');
      }
    },
    [step]
  );

  const handleGroupTypeSelected = useCallback(
    (groupType: GroupType, templateId?: store.GroupTemplateId) => {
      trackEvent(AnalyticsEvent.CreateOptionSelected, {
        option: groupType,
      });
      if (groupType === 'quick') {
        // Quick group goes to member selection without template
        setSelectedTemplateId(undefined);
        setStep('createGroup');
      } else if (groupType === 'template' && templateId) {
        setSelectedTemplateId(templateId);
        // Only basic-group template goes to title input, others skip to member selection
        if (templateId === 'basic-group') {
          setStep('setGroupTitle');
        } else {
          setStep('createGroup');
        }
      }
    },
    []
  );

  const handleTitleSubmitted = useCallback((title: string) => {
    setGroupTitle(title);
    setStep('createGroup');
  }, []);

  const handleSubmit = useCallback(
    async (params: CreateChatParams) => {
      if (submitInFlightRef.current || isCreatingChat) {
        return;
      }
      submitInFlightRef.current = true;
      try {
        const didCreate = await createChat(params);
        if (didCreate) {
          setStep('initial');
          setSelectedTemplateId(undefined);
          setGroupTitle(undefined);
          setSelectedContactIds([]);
        } else if (params.type === 'agent' || params.type === 'project') {
          setStep('selectType');
        }
      } finally {
        submitInFlightRef.current = false;
      }
    },
    [createChat, isCreatingChat]
  );

  const handleTypeSelected = useCallback(
    (type: ChatType) => {
      trackEvent(AnalyticsEvent.CreateOptionSelected, {
        option: type,
      });
      if (type === 'agent') {
        setStep('createAgent');
        void handleSubmit({ type: 'agent' });
      } else if (type === 'project') {
        setStep('setProjectTitle');
      } else if (type === 'group') {
        setStep('selectGroupType');
      } else {
        setStep(`create${capitalize(type)}` as Step);
      }
    },
    [handleSubmit]
  );

  useImperativeHandle(
    ref,
    () => ({
      open,
      close: () => {
        setStep('initial');
        setSelectedTemplateId(undefined);
        setGroupTitle(undefined);
        setSelectedContactIds([]);
      },
    }),
    [open]
  );

  const [selectedContactIds, setSelectedContactIds] = useState<string[]>([]);

  const handleSelectDmContact = useCallback(
    (contactId: string) => {
      handleSubmit({ type: 'dm', contactId });
    },
    [handleSubmit]
  );

  const handleProjectTitleSubmitted = useCallback(
    (title: string) => {
      setStep('createProject');
      void handleSubmit({ type: 'project', title });
    },
    [handleSubmit]
  );
  const projectTitleSheet = (
    <GroupTitleInputSheet
      open={step === 'setProjectTitle'}
      onOpenChange={handleOpenChange}
      onSubmitTitle={handleProjectTitleSubmitted}
      title={CHAT_TYPE_CONFIG.project.title}
      subtitle={CHAT_TYPE_CONFIG.project.subtitle}
      placeholder="Project name"
      autoFocus
      submitLabel="Create"
    />
  );

  const handlePressCreateGroup = useCallback(async () => {
    handleSubmit({
      type: 'group',
      contactIds: selectedContactIds,
      templateId: selectedTemplateId,
      title: groupTitle,
    });
  }, [handleSubmit, selectedContactIds, selectedTemplateId, groupTitle]);

  const chatType =
    step === 'createDm' ? 'dm' : step === 'createGroup' ? 'group' : 'joinGroup';

  const triggerWithOnPress = useMemo(() => {
    if (!trigger || !isValidElement(trigger)) return null;
    return cloneElement(trigger, {
      onPress: open,
      'data-testid': 'CreateChatSheetTrigger',
    } as Partial<{ onPress: () => void; 'data-testid': string }>);
  }, [open, trigger]);

  return !isWindowNarrow ? (
    <>
      {triggerWithOnPress}
      <ActionSheet
        open={step === 'selectType'}
        onOpenChange={handleOpenChange}
        mode="dialog"
        closeButton
        dialogContentProps={{ width: 380 }}
      >
        <ActionSheet.SimpleHeader title="Start a conversation" />
        <ActionSheet.Content>
          <TypeSelectionContent onSelectType={handleTypeSelected} />
        </ActionSheet.Content>
      </ActionSheet>
      <GroupTypeSelectionSheet
        open={step === 'selectGroupType'}
        onOpenChange={handleOpenChange}
        onSelectGroupType={handleGroupTypeSelected}
      />
      <GroupTitleInputSheet
        open={step === 'setGroupTitle'}
        onOpenChange={handleOpenChange}
        onSubmitTitle={handleTitleSubmitted}
      />
      {projectTitleSheet}
      <ActionSheet
        open={step === 'createJoinGroup'}
        onOpenChange={handleOpenChange}
        mode="dialog"
        closeButton
        dialogContentProps={{ width: 600 }}
      >
        <View flex={1}>
          <JoinGroupFormContent
            chatType={chatType}
            open={step === 'createJoinGroup'}
            close={() => setStep('initial')}
          />
        </View>
      </ActionSheet>
      <ActionSheet
        open={step === 'createDm' || step === 'createGroup'}
        onOpenChange={handleOpenChange}
        mode="dialog"
        closeButton
        dialogScrollEnabled={false}
        dialogContentProps={{ width: 600 }}
      >
        <View flex={1} padding="$m">
          <CreateChatFormContent
            chatType={step === 'createDm' ? 'dm' : 'group'}
            isCreating={isCreatingChat}
            onSelectDmContact={handleSelectDmContact}
            onSelectedChange={setSelectedContactIds}
            onCreateGroup={handlePressCreateGroup}
          />
        </View>
      </ActionSheet>
    </>
  ) : (
    <>
      <CreateChatTypeSheet
        open={step === 'selectType'}
        onOpenChange={handleOpenChange}
        onSelectType={handleTypeSelected}
      />
      <GroupTypeSelectionSheet
        open={step === 'selectGroupType'}
        onOpenChange={handleOpenChange}
        onSelectGroupType={handleGroupTypeSelected}
      />
      <GroupTitleInputSheet
        open={step === 'setGroupTitle'}
        onOpenChange={handleOpenChange}
        onSubmitTitle={handleTitleSubmitted}
      />
      {projectTitleSheet}
      <CreateChatInviteSheet
        open={step === 'createDm' || step === 'createGroup'}
        onOpenChange={handleOpenChange}
        onSubmit={handleSubmit}
        chatType={step === 'createDm' ? 'dm' : 'group'}
        isCreating={isCreatingChat}
        templateId={selectedTemplateId}
        title={groupTitle}
      />
      <JoinGroupSheet
        open={step === 'createJoinGroup'}
        onOpenChange={handleOpenChange}
      />
    </>
  );
});

function TypeSelectionContent({
  onSelectType,
}: {
  onSelectType: (type: ChatType) => void;
}) {
  const isWindowNarrow = useIsWindowNarrow();
  const { value: hasAgent } = db.hostingBotEnabled.useStorageItem();
  const hasAvailableAgent = Boolean(AGENT_SHIP_OVERRIDE) || hasAgent;
  const [projectsEnabled] = useFeatureFlag('projectWorkspaces');
  const actions = useMemo(
    () =>
      createTypeActions(
        onSelectType,
        hasAvailableAgent,
        isWindowNarrow,
        projectsEnabled
      ),
    [hasAvailableAgent, isWindowNarrow, onSelectType, projectsEnabled]
  );
  return (
    <>
      <ActionSheet.ActionGroup accent="neutral">
        {actions.map((action, index) => (
          <ActionSheet.Action
            key={index}
            action={action}
            testID={action.testID}
            // Phones keep the standard row inset that lines rows up with
            // the sheet header.
            {...(isWindowNarrow ? null : { paddingHorizontal: '$xl' })}
          />
        ))}
      </ActionSheet.ActionGroup>
      {/* Held back on mobile for now where the agent flow exists; the desktop
          sidebars share this sheet, and a user with no agent keeps it. */}
      {(!isWindowNarrow || !hasAvailableAgent) && (
        <View
          paddingHorizontal="$2xl"
          paddingTop="$l"
          paddingBottom="$l"
          alignItems="center"
        >
          <Button
            fill="text"
            intent="secondary"
            size="small"
            onPress={() => onSelectType('joinGroup')}
            label={CHAT_TYPE_CONFIG.joinGroup.actionTitle}
          />
        </View>
      )}
    </>
  );
}

export function CreateChatTypeSheet({
  open,
  onOpenChange,
  onSelectType,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelectType: (type: ChatType) => void;
}) {
  return (
    <ActionSheet open={open} onOpenChange={onOpenChange} modal>
      <ActionSheet.SimpleHeader title="Start a conversation" />
      <ActionSheet.Content>
        <TypeSelectionContent onSelectType={onSelectType} />
      </ActionSheet.Content>
    </ActionSheet>
  );
}

export function CreateChatInviteSheet({
  open,
  onOpenChange,
  onSubmit,
  chatType,
  isCreating,
  templateId,
  title,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (params: CreateChatParams) => void;
  chatType: 'dm' | 'group';
  isCreating: boolean;
  templateId?: store.GroupTemplateId;
  title?: string;
}) {
  const [screenScrolling, setScreenScrolling] = useState(false);
  const [selectedContactIds, setSelectedContactIds] = useState<string[]>([]);
  const [contentKey, setContentKey] = useState(0);

  // The sheet stays mounted across opens, so ContactBook's internal selection
  // and search state would otherwise leak into the next creation flow. Clear
  // our selection and remount the form whenever the sheet closes.
  useEffect(() => {
    if (!open) {
      setSelectedContactIds([]);
      setContentKey((key) => key + 1);
    }
  }, [open]);

  const handleSelectDmContact = useCallback(
    (contactId: string) => {
      onSubmit({ type: 'dm', contactId });
    },
    [onSubmit]
  );

  const handlePressCreateGroup = useCallback(async () => {
    onSubmit({
      type: 'group',
      contactIds: selectedContactIds,
      templateId,
      title,
    });
  }, [onSubmit, selectedContactIds, templateId, title]);

  return (
    <ActionSheet
      disableDrag={screenScrolling}
      moveOnKeyboardChange
      open={open}
      onOpenChange={onOpenChange}
      snapPoints={[90]}
      snapPointsMode="percent"
      // The nested ContactBook owns vertical pans on Android, the only
      // platform this acts on. Back and the scrim still dismiss.
      enableContentPanningGesture={false}
      modal
    >
      <CreateChatFormContent
        key={contentKey}
        chatType={chatType}
        isCreating={isCreating}
        onSelectDmContact={handleSelectDmContact}
        onSelectedChange={setSelectedContactIds}
        onCreateGroup={handlePressCreateGroup}
        onScrollChange={setScreenScrolling}
      />
    </ActionSheet>
  );
}

export function JoinGroupSheet({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <ActionSheet
      moveOnKeyboardChange
      open={open}
      onOpenChange={onOpenChange}
      modal
    >
      <YStack flex={1}>
        <JoinGroupFormContent
          chatType="joinGroup"
          open={open}
          close={() => onOpenChange(false)}
        />
      </YStack>
    </ActionSheet>
  );
}

function useCreateChat() {
  const [isCreatingChat, setIsCreatingChat] = useState(false);
  const [createChatError, setCreateChatError] = useState<string | null>(null);
  const { navigateToGroup, navigateToChannel } = useRootNavigation();
  const agentQuickStartRef = useRef<Promise<void> | null>(null);
  const createChat = useCallback(
    async (params: CreateChatParams) => {
      setIsCreatingChat(true);
      try {
        if (params.type === 'dm') {
          const channel = await store.upsertDmChannel({
            participants: [params.contactId],
          });
          navigateToChannel(channel);
        } else if (params.type === 'agent') {
          if (!agentQuickStartRef.current) {
            const requestId = getRandomId();
            agentQuickStartRef.current = (async () => {
              const ownerId = api.getCurrentUserId();
              const furnishing = await store.startAgentGroupFurnishing({
                agentShipId: AGENT_SHIP_OVERRIDE || undefined,
                requestId,
              });
              navigateToChannel(furnishing.chatChannel);
              finishFurnishingInBackground({
                furnishing,
                ownerId,
                onError: setCreateChatError,
              });
            })().finally(() => {
              agentQuickStartRef.current = null;
            });
          }
          await agentQuickStartRef.current;
        } else if (params.type === 'project') {
          const ownerId = api.getCurrentUserId();
          const project = await store.startProjectWorkspace({
            title: params.title,
            agentShipId: AGENT_SHIP_OVERRIDE || undefined,
            requestId: getRandomId(),
          });
          navigateToChannel(project.chatChannel);
          if (!project.isProject) {
            Alert.alert(
              'Not a project yet',
              'Your workspace is ready, but it could not be set up as a project. Opening it again will try again.'
            );
          }
          finishFurnishingInBackground({
            furnishing: project,
            ownerId,
            skipNotebook: true,
            onError: setCreateChatError,
          });
        } else {
          // Check if a template was selected
          let group: db.Group;
          if (params.templateId) {
            group = await store.createGroupFromTemplate({
              memberIds: params.contactIds,
              templateId: params.templateId,
              title: params.title,
            });
          } else {
            // No template, use default group
            group = await store.createDefaultGroup({
              memberIds: params.contactIds,
              title: params.title,
            });
          }
          navigateToGroup(group.id);
        }
        return true;
      } catch (e) {
        logger.trackError('createChat Failed', e);
        setCreateChatError(e.message);
        return false;
      } finally {
        setIsCreatingChat(false);
      }
    },
    [navigateToChannel, navigateToGroup]
  );

  return { isCreatingChat, createChatError, createChat };
}

/** Follow a workspace's setup after its chat is open, retrying what fails. */
function finishFurnishingInBackground({
  furnishing,
  ownerId,
  skipNotebook,
  onError,
}: {
  furnishing: store.AgentGroupFurnishingStart;
  ownerId: string;
  skipNotebook?: boolean;
  onError: (message: string) => void;
}) {
  const retryLater = (groupId: string) =>
    void retryLaterAgentGroupFurnishing({
      agentShipId: AGENT_SHIP_OVERRIDE || undefined,
      groupId,
      ownerId,
      skipNotebook,
    });
  void furnishing.complete
    .then((completed) => {
      completed.tail.catch((error) => {
        logger.trackError(
          'Agent group standing repair failed; scheduling retry',
          error
        );
        retryLater(completed.group.id);
      });
    })
    .catch((error) => {
      logger.trackError('Agent group setup failed after opening', error);
      onError(
        error instanceof Error
          ? error.message
          : 'The Tlonbot workspace could not finish setup.'
      );
      retryLater(furnishing.group.id);
    });
}

async function retryLaterAgentGroupFurnishing({
  agentShipId,
  groupId,
  ownerId,
  skipNotebook,
}: {
  agentShipId?: string;
  groupId: string;
  ownerId: string;
  skipNotebook?: boolean;
}) {
  for (const delayMs of [30_000, 60_000]) {
    await new Promise<void>((resolve) => setTimeout(resolve, delayMs));
    try {
      if (api.getCurrentUserId() !== ownerId) return;
      const repaired = await store.ensureAgentGroupFurnished({
        agentShipId,
        groupId,
        skipNotebook,
      });
      await repaired.tail;
      return;
    } catch (error) {
      logger.trackError('Agent group furnishing retry failed', error);
    }
  }
}
