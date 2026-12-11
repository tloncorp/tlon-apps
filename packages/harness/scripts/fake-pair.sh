#!/bin/bash
# Boot a bot and its owner as two fake ships on the network $FAKE_NET, the way
# Hosting provisions a bot but with ships of any name:
#
#   scripts/fake-pair.sh [BOT] [OWNER]
#
# BOT and OWNER default to two random galaxies with no pier on the network.
#
# - BOT runs Harness with OWNER as its owner, as `just fake-dev BOT OWNER`
#   sets it up, and its %steward names OWNER as its owner.
# - OWNER runs no Harness, so it does not treat its bot's replies as DMs to a
#   bot of its own. It boots from the pill urbit fetches, which carries
#   %landscape: the web client needs its %docket for /session.js and for the
#   %groups version it reads capabilities from.
# - OWNER's %steward trusts BOT, which is how the app knows OWNER has a bot.
# - Both run this checkout's %groups desk, built with the root `just build`.
#
# With OPENROUTER_API_KEY set, BOT answers through OpenRouter with $MODEL,
# anthropic/claude-haiku-5.5 by default. HTTP ports are the first free ones of
# $FAKE_NET_PORTS on the network.

root=$(cd "$(dirname "$0")/.." && pwd)
cd "$root" || exit 1
source scripts/ship-lib.sh

galaxies="zod nec bud wes sev per sut let ful pen syt dur wep ser wyl sun ryp syx
dyr nup heb peg lup dep dys put lug hec ryt tyv syd nex lun mep lut sep pes del sul
ped tem led tul met wen byn hex feb pyl dul het mev rut tyl wyd tep bes dex sef wyc
bur der nep pur rys reb den nut sub pet rul syn reg tyd sup sem wyn rec meg net sec
mul nym tev web sum mut nyx rex teb fus hep ben mus wyx sym sel ruc dec wex syr wet
dyl myn mes det bet bel tux tug myr pel syp ter meb set dut deg tex sur fel tud nux
rux ren wyt nub med lyt dus neb rum tyn seg lyx pun res red fun rev ref mec ted rus
bex leb dux ryn num pyx ryg ryx fep tyr tus tyc leg nem fer mer ten lus nus syl tec
mex pub rym tuc fyl lep deb ber mug hut tun byl sud pem dev lur def bus bep run mel
pex dyt byt typ lev myl wed duc fur fex nul luc len ner lex rup ned lec ryd lyd fen
wel nyd hus rel rud nes hes fet des ret dun ler nyr seb hul ryl lud rem lys fyn wer
ryc sug nys nyl lyn dyn dem lux fed sed bec mun lyr tes mud nyt byr sen weg fyr mur
tel rep teg pec nel nev fes"

# A galaxy with no pier or container on the network yet, other than $1.
function random_galaxy
{
  local name names
  read -r -d '' -a names <<<"$galaxies"
  while true
  do
    name=${names[RANDOM % ${#names[@]}]}
    [ "$name" != "$1" ] || continue
    running "$net" && has_pier "$name" && continue
    $runtime inspect "$net-$name" > /dev/null 2>&1 && continue
    echo "$name"
    return
  done
}

# The first port of $net_ports that no ship on the network serves, other
# than $1.
function free_port
{
  local used port
  used=$($runtime ps -aq --filter "label=fakeship.net=$net" |
    xargs -r $runtime inspect -f '{{range .Config.Env}}{{println .}}{{end}}' |
    sed -n 's/^HTTP_PORT=//p')
  for port in $(seq "${net_ports%-*}" "${net_ports#*-}")
  do
    [ "$port" != "$1" ] || continue
    grep -qx "$port" <<<"$used" || { echo "$port"; return; }
  done
  return 1
}

# Poke %steward on ~$1, served at $2, with the steward-action-1 JSON $3, as
# the ship itself: the core actions take pokes only from our. Retries while
# the agent reloads after a desk update.
function steward_poke
{
  local jar code status attempt
  jar=$(mktemp)
  select_ship "$1"
  code=$(login_code "$1")
  for attempt in $(seq 1 60)
  do
    curl -s -c "$jar" -d "password=$code" "http://$2/~/login" -o /dev/null
    status=$(curl -s -b "$jar" -o /dev/null -w '%{http_code}' -X PUT \
      "http://$2/~/channel/fake-pair-$1-$attempt-$RANDOM" -H 'Content-Type: application/json' \
      -d "[{\"id\":1,\"action\":\"poke\",\"ship\":\"$1\",\"app\":\"steward\",\"mark\":\"steward-action-1\",\"json\":$3}]")
    [ "$status" == 204 ] && { rm -f "$jar"; return 0; }
    sleep 5
  done
  rm -f "$jar"
  echo "~$1 refused the %steward poke $3 (HTTP $status)" >&2
  return 1
}

# Push this checkout's %groups desk to ~$1.
function push_groups
{
  select_ship "$1"
  { mount_desk groups && update_desk groups /repo/desk-out; } ||
    { echo "Failed to update %groups on ~$1" >&2; return 1; }
}

bot=${1#\~}
owner=${2#\~}
[ -n "$bot" ] || bot=$(random_galaxy "$owner")
[ -n "$owner" ] || owner=$(random_galaxy "$bot")
[ "$bot" != "$owner" ] || { echo "the bot and its owner must be different ships" >&2; exit 1; }
echo "Bot ~$bot, owner ~$owner, on network $net"
# The click helpers read the ship that select_ship last chose.
select_ship "$bot" || exit 1
source scripts/setup-lib.sh

echo "Building this checkout's %groups desk"
(cd "$repo" && just build) || { echo "Failed to build %groups"; exit 1; }

bot_port=$(free_port) || { echo "no free port in $net_ports"; exit 1; }
HTTP_PORT=$bot_port scripts/setup-fake-dev.sh "~$bot" "~$owner" || exit 1

owner_port=$(free_port "$bot_port") || { echo "no free port in $net_ports"; exit 1; }
if has_pier "$owner"
then
  echo "~$owner already has a pier in volume $volume; remove the network with just fake-remove"
  exit 1
fi
echo "Booting ~$owner from urbit's own pill"
start_ship "$owner" "$owner_port" "" default || exit 1
await_ship "$owner" "$owner_port" || exit 1

for ship in "$bot" "$owner"
do
  echo "Updating %groups on ~$ship"
  push_groups "$ship" || exit 1
done

bot_web=$(address "$bot_port")
owner_web=$(address "$owner_port")
echo "Pairing ~$bot with ~$owner in %steward"
steward_poke "$bot" "$bot_web" "{\"configure\":{\"owner\":\"~$owner\"}}" || exit 1
steward_poke "$owner" "$owner_web" "{\"trust-bot\":{\"ship\":\"~$bot\"}}" || exit 1

if [ -n "$OPENROUTER_API_KEY" ]
then
  model=${MODEL:-anthropic/claude-haiku-5.5}
  echo "Connecting ~$bot to OpenRouter ($model)"
  printf '%s\n' "$OPENROUTER_API_KEY" |
    CLICK=$repo/packages/harness/scripts/ship-click scripts/harness/provider.sh "$bot" openrouter "$model" > /dev/null ||
    { echo "Failed to connect OpenRouter"; exit 1; }
else
  echo "OPENROUTER_API_KEY is unset; connect a model with: just provider $bot openrouter <model>"
fi

select_ship "$owner"
owner_code=$(login_code "$owner")
select_ship "$bot"
bot_code=$(login_code "$bot")
echo
echo "Bot   ~$bot:   http://$bot_web   login ~$bot_code"
echo "Owner ~$owner:   http://$owner_web   login ~$owner_code"
echo "Web app as ~$owner, from apps/tlon-web:"
echo "  SHIP_URL=http://$owner_web pnpm dev-no-ssl"
echo "Remove both with: just fake-remove"
