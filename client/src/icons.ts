// The one place that knows which icon library the app uses. Everything else
// asks for an icon by what it is for (`<AppIcon name="feed" />`), so changing
// libraries means changing this file only. Names describe the role, not the
// glyph: `awaiting`, not `clock`.
import Ai from "~icons/lucide/wand-sparkles";
import Awaiting from "~icons/lucide/user-round-clock";
import Back from "~icons/lucide/arrow-left";
import Ball from "~icons/lucide/volleyball";
import Brand from "~icons/lucide/grip";
import Calendar from "~icons/lucide/calendar";
import CalendarOff from "~icons/lucide/calendar-x";
import Camera from "~icons/lucide/camera";
import Check from "~icons/lucide/check";
import CheckAll from "~icons/lucide/check-check";
import Chat from "~icons/lucide/messages-square";
import Clock from "~icons/lucide/clock";
import Close from "~icons/lucide/x";
import Collapse from "~icons/lucide/chevron-left";
import Comment from "~icons/lucide/message-circle";
import Confirmed from "~icons/lucide/circle-check";
import Declined from "~icons/lucide/circle-x";
import Delete from "~icons/lucide/trash-2";
import Description from "~icons/lucide/align-left";
import Disclose from "~icons/lucide/chevron-down";
import Edit from "~icons/lucide/pencil";
import Email from "~icons/lucide/mail";
import Ended from "~icons/lucide/hourglass";
import Euro from "~icons/lucide/euro";
import Expand from "~icons/lucide/chevron-right";
import Feed from "~icons/lucide/newspaper";
import FeatureDefault from "~icons/lucide/circle";
import Forward from "~icons/lucide/arrow-right";
import Full from "~icons/lucide/users-round";
import Home from "~icons/lucide/house";
import Image from "~icons/lucide/image";
import Location from "~icons/lucide/map-pin";
import Lock from "~icons/lucide/lock";
import Lights from "~icons/lucide/sun";
import Message from "~icons/lucide/message-square";
import Minus from "~icons/lucide/minus";
import Monitor from "~icons/lucide/monitor-activity";
import Muted from "~icons/lucide/volume-x";
import Options from "~icons/lucide/sliders-horizontal";
import Parking from "~icons/lucide/square-parking";
import Play from "~icons/lucide/gamepad-2";
import PlayMedia from "~icons/lucide/play";
import Players from "~icons/lucide/users";
import Plus from "~icons/lucide/plus";
import Position from "~icons/lucide/shirt";
import Price from "~icons/lucide/wallet";
import Redistribute from "~icons/lucide/shuffle";
import Refresh from "~icons/lucide/rotate-cw";
import Room from "~icons/lucide/door-open";
import Search from "~icons/lucide/search";
import Send from "~icons/lucide/send";
import Settings from "~icons/lucide/settings";
import Showers from "~icons/lucide/shower-head";
import SignIn from "~icons/lucide/log-in";
import SignOut from "~icons/lucide/log-out";
import Sound from "~icons/lucide/volume-2";
import Spinner from "~icons/lucide/loader-circle";
import Stop from "~icons/lucide/square";
import SwitchToPlay from "~icons/lucide/eye";
import Tag from "~icons/lucide/tag";
import UserRound from "~icons/lucide/user-round";
import UserGone from "~icons/lucide/user-x";
import Video from "~icons/lucide/film";
import Water from "~icons/lucide/glass-water";
import GalleryVertical from "~icons/lucide/gallery-vertical";
import Users from "~icons/lucide/user-round-group";

export const icons = {
  ai: Ai,
  awaiting: Awaiting,
  back: Back,
  brand: Brand,
  calendar: Calendar,
  calendarOff: CalendarOff,
  camera: Camera,
  chat: Chat,
  check: Check,
  checkAll: CheckAll,
  clock: Clock,
  close: Close,
  collapse: Collapse,
  comment: Comment,
  confirmed: Confirmed,
  declined: Declined,
  delete: Delete,
  description: Description,
  disclose: Disclose,
  edit: Edit,
  email: Email,
  ended: Ended,
  euro: Euro,
  expand: Expand,
  feed: Feed,
  forward: Forward,
  full: Full,
  galleryVertical: GalleryVertical,
  home: Home,
  image: Image,
  location: Location,
  lock: Lock,
  message: Message,
  minus: Minus,
  monitor: Monitor,
  muted: Muted,
  options: Options,
  play: Play,
  playMedia: PlayMedia,
  players: Players,
  plus: Plus,
  position: Position,
  price: Price,
  redistribute: Redistribute,
  refresh: Refresh,
  room: Room,
  search: Search,
  send: Send,
  settings: Settings,
  signIn: SignIn,
  signOut: SignOut,
  sound: Sound,
  spinner: Spinner,
  stop: Stop,
  switchToPlay: SwitchToPlay,
  tag: Tag,
  user: UserRound,
  userGone: UserGone,
  video: Video,
  users: Users,

  // What a venue offers, keyed by the feature's name (see featureIcons.ts).
  feature: {
    ball: Ball,
    showers: Showers,
    parking: Parking,
    lights: Lights,
    water: Water,
    other: FeatureDefault,
  },
} as const;

type FlatName = Exclude<keyof typeof icons, "feature">;
type FeatureName = keyof typeof icons.feature;

export type IconName = FlatName | `feature.${FeatureName}`;

export const iconFor = (name: IconName) => {
  if (name.startsWith("feature.")) {
    return icons.feature[name.slice("feature.".length) as FeatureName];
  }
  return icons[name as FlatName];
};
