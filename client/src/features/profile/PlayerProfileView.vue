<template>
  <!-- Bottom room for the floating nav, so the last row scrolls clear of it
       (NAV-25). -->
  <div class="!mx-auto flex w-full max-w-3xl flex-col !pb-24">
    <BackButton />

    <!-- PROF-29: an id that isn't a number never reaches the server. -->
    <div
      v-if="notFound"
      class="flex flex-col items-center !gap-3 !pt-16 text-center"
      data-not-found
    >
      <AppIcon name="userGone" class="text-3xl text-surface-200" />
      <h1 class="text-base font-semibold text-surface-700">Player not found</h1>
      <RouterLink
        :to="{ name: 'home' }"
        class="text-sm font-medium text-primary-600 hover:underline"
      >
        Back to games
      </RouterLink>
    </div>

    <div
      v-else-if="isError"
      class="flex flex-col items-center !gap-3 !pt-16 text-center"
      data-load-error
    >
      <p class="text-sm text-surface-500">Couldn't load this profile.</p>
      <Button
        label="Try again"
        size="small"
        severity="secondary"
        @click="refetch()"
      />
    </div>

    <template v-else>
      <!-- PROF-70. The skeleton has the header's shape, so nothing jumps
           when the profile lands. -->
      <header
        class="flex flex-col items-center !gap-3 !pt-4 text-center"
        :aria-busy="!profile"
      >
        <PlayerAvatar
          v-if="profile"
          :name="profile.name"
          :picture-url="profile.picture_url"
          class="h-[100px] w-[100px] text-3xl shadow-md ring-4 ring-white"
        />
        <span
          v-else
          class="h-[100px] w-[100px] animate-pulse rounded-full bg-surface-100"
        />

        <template v-if="profile">
          <h1 class="text-xl font-bold tracking-tight text-surface-900">
            {{ profile.name }}
          </h1>

          <!-- Never the email (PROF-32): the profile doesn't carry one. -->
          <ul
            role="list"
            class="flex flex-wrap justify-center !gap-x-1.5 !gap-y-1 text-xs text-surface-500"
            data-profile-meta
          >
            <li
              v-for="item in meta"
              :key="item.icon"
              class="flex items-center !gap-1 not-last:after:-ml-1 not-last:after:content-[',']"
            >
              <AppIcon :name="item.icon" class="text-surface-400" />
              {{ item.text }}
            </li>
          </ul>

          <p
            v-if="profile.bio"
            class="max-w-sm whitespace-pre-line text-sm text-surface-600"
            data-profile-bio
          >
            {{ profile.bio }}
          </p>

          <!-- PROF-74: always both, whatever the grid holds. -->
          <div
            v-if="isOwn"
            class="!mt-1 grid w-full max-w-xs grid-cols-2 !gap-x-2 !gap-y-1"
            data-own-actions
          >
            <Button
              label="Edit"
              size="small"
              severity="secondary"
              aria-haspopup="dialog"
              data-edit-profile
              @click="editing = true"
            />
            <Button
              label="Add"
              size="small"
              severity="secondary"
              data-add-media
              @click="picker?.click()"
              ><template #icon><AppIcon name="plus" /></template
            ></Button>
            <!-- PROF-60: photos and clips. -->
            <input
              ref="picker"
              type="file"
              :accept="MEDIA_ACCEPT"
              multiple
              class="hidden"
              data-media-picker
              @change="onPick"
            />
            <p
              v-if="refusal"
              role="alert"
              class="col-span-2 text-xs text-red-600"
              data-media-refusal
            >
              {{ refusal }}
            </p>
          </div>
        </template>
        <template v-else>
          <span class="h-6 w-40 animate-pulse rounded bg-surface-100" />
          <span class="h-4 w-56 animate-pulse rounded bg-surface-100" />
        </template>
      </header>

      <MediaGrid
        v-if="profile"
        :player-id="id"
        :own="isOwn"
        :uploads="uploads"
        @dismiss="dismiss"
      />
    </template>

    <!-- PROF-28. A sheet from the bottom on phones, where the keyboard and
         the thumb are; a plain dialog from sm up. The form mounts on open, so
         it starts from the saved account each time, and any way of closing
         other than the tick drops what was typed. -->
    <Dialog
      v-if="isOwn"
      v-model:visible="editing"
      header="Edit profile"
      modal
      dismissable-mask
      :position="isPhone ? 'bottom' : 'center'"
      :draggable="false"
      :class="
        isPhone
          ? '!m-0 max-h-[90dvh] w-full !rounded-b-none'
          : 'w-full max-w-md'
      "
    >
      <!-- A quiet ✕ until something changes, then a bold "Save" in the
           primary colour that pops in, as iOS does: a bare ✓ reads as
           "already saved", not as a button. -->
      <template #closebutton="{ closeCallback }">
        <Transition
          mode="out-in"
          enter-active-class="transition duration-150 ease-out"
          enter-from-class="opacity-0 scale-75"
        >
          <Button
            v-if="editForm?.dirty"
            key="save"
            label="Save ?"
            text
            size="small"
            class="!px-3 !font-bold"
            :loading="editForm.saving"
            :disabled="!editForm.valid"
            data-save
            @click="saveAndClose"
          />
          <Button
            v-else
            key="close"
            aria-label="Close"
            severity="secondary"
            text
            rounded
            size="small"
            data-close
            @click="closeCallback"
            ><template #icon><AppIcon name="close" /></template
          ></Button>
        </Transition>
      </template>
      <ProfileEditForm ref="editForm" />
    </Dialog>
  </div>
</template>

<script setup lang="ts">
import type { IconName } from "@/icons";
import AppIcon from "@/components/AppIcon.vue";
import { computed, ref, useTemplateRef } from "vue";
import { useIsPhone } from "@/composables/useIsPhone";
import { Button, Dialog } from "primevue";
import BackButton from "@/components/BackButton.vue";
import PlayerAvatar from "@/components/PlayerAvatar.vue";
import ProfileEditForm from "./components/ProfileEditForm.vue";
import MediaGrid from "./components/MediaGrid.vue";
import { useAuthStore } from "@/stores/auth";
import { isNotFound, useGetPlayer } from "./composables/queries";
import { memberSince, positionLabel } from "./composables/profileRules";
import { MEDIA_ACCEPT } from "./composables/mediaRules";
import { useMediaUploads } from "./composables/useMediaUploads";

const props = defineProps<{ id: number }>();

const authStore = useAuthStore();

const validId = computed(() => Number.isInteger(props.id) && props.id > 0);

// Shares the details card's cache (PROF-11), so a profile opened from the
// card paints at once. A 404 is final; retrying it only delays the message.
const {
  data: profile,
  isError,
  error,
  refetch,
} = useGetPlayer(() => props.id, {
  enabled: validId,
  retry: (failureCount: number, error: Error) =>
    !isNotFound(error) && failureCount < 3,
});

const notFound = computed(
  () => !validId.value || (isError.value && isNotFound(error.value))
);

const isOwn = computed(() => authStore.account?.id === props.id);

const editing = ref(false);
const editForm =
  useTemplateRef<InstanceType<typeof ProfileEditForm>>("editForm");

const saveAndClose = async () => {
  if (await editForm.value?.save()) editing.value = false;
};
const isPhone = useIsPhone();

const { uploads, refusal, add, dismiss } = useMediaUploads(() => props.id);
const picker = useTemplateRef<HTMLInputElement>("picker");

// Cleared after reading, so picking the same file again still fires change.
const onPick = () => {
  const input = picker.value;
  if (!input?.files) return;
  add(Array.from(input.files));
  input.value = "";
};

// PROF-70: the small line under the name. Unset fields drop out rather than
// reading "Not set", which on someone's page is just noise.
const meta = computed(() => {
  if (!profile.value) return [];
  const { position, city, created_at } = profile.value;
  const items: { icon: IconName; text: string | null | undefined }[] = [
    { icon: "position", text: positionLabel(position) },
    { icon: "location", text: city },
    {
      icon: "calendar",
      text: `Member since ${memberSince(created_at)}`,
    },
  ];
  return items.filter(
    (item): item is { icon: IconName; text: string } => !!item.text
  );
});
</script>
