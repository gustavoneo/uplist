import focoxPlayLogo from "@/assets/focox-play.jpg.asset.json";
import king4kLogo from "@/assets/activation-logos/king-4k.asset.json";
import funPlayProLogo from "@/assets/fun-play-pro-logo.jpg.asset.json";
import iboXPlayerLogo from "@/assets/ibo-xplayer-logo.png.asset.json";
import assistPlusLogo from "@/assets/assist-plus-logo-square.png.asset.json";
import duplexPlayLogo from "@/assets/iptv-duplex-play-logo-square.png.asset.json";
import dreamTvLogo from "@/assets/dream-tv-logo.png.asset.json";
import epicPlayLogo from "@/assets/epic-play-logo.png.asset.json";
import smartIptvPlayerLogo from "@/assets/activation-logos/smart-iptv-player.asset.json";
import boxPlayerLogo from "@/assets/box-player-logo.jpg.asset.json";
import boxPrimeLogo from "@/assets/box-prime.jpg.asset.json";
import boxLiteLogo from "@/assets/box-lite.jpg.asset.json";
import iptvPlayLogo from "@/assets/iptv-play.png.asset.json";
import bobPremiumLogo from "@/assets/bob-premium-logo.png.asset.json";
import bobProLogo from "@/assets/activation-logos/bob-pro.asset.json";
import iptvPlayerLogo from "@/assets/iptv-player-logo.png.asset.json";
import capPlayerLogo from "@/assets/cap-player-logo.png.asset.json";
import fastPlayerLogo from "@/assets/fast-player-logo.png.asset.json";
import iboPlayerProLogo from "@/assets/ibo-player-pro.png.asset.json";
import iboProPlayerLogo from "@/assets/ibo-pro-player.png.asset.json";
import ibPlayerProLogo from "@/assets/ib-player-pro.jpg.asset.json";
import iboSmartersLogo from "@/assets/ibo-smarters-player-logo.jpg.asset.json";
import vuPlayerLogo from "@/assets/vu-player-pro.png.asset.json";
import iptv4kLogo from "@/assets/iptv-4k-logo.png.asset.json";
import iptvPlusLogo from "@/assets/iptv-plus.png.asset.json";
import iptvProLogo from "@/assets/iptv-pro.png.asset.json";
import flixProLogo from "@/assets/flix-pro-player.png.asset.json";
import flixnetLogo from "@/assets/flixnet-player.png.asset.json";
import orionPlayLogo from "@/assets/orion-play.png.asset.json";

// App catalog supplied by the user (name + logo URL).
export interface CatalogApp { id: string; name: string; logo: string; direct: boolean }

export const APP_CATALOG: CatalogApp[] = [
 { id: "box-lite", name: "BOX LITE", logo: boxLiteLogo.url, direct: true },
 { id: "box-prime", name: "BOX PRIME", logo: boxPrimeLogo.url, direct: true },
 { id: "orion-play", name: "ORION PLAY", logo: orionPlayLogo.url, direct: true },
 { id: "ib-player-pro", name: "IB PLAYER PRO", logo: ibPlayerProLogo.url, direct: true },
 {
  "id": "9xtream-4k-player",
  "name": "9XTREAM 4K ULTRA HD",
  "logo": "https://d690eca1cc598e984c14889e63f8a117.cdn.bubble.io/f1747326312055x149432657602591700/logo%209xtream%204k%20player.png",
  "direct": true
 },
 {
  "id": "bob-player",
  "name": "BOB PLAYER",
  "logo": "https://6a9bd0424edabae5e843df4b48b6f4c6.cdn.bubble.io/f1721051203614x110778080324160930/BOB%20Player.png",
  "direct": true
 },
 {
  "id": "ibo-player",
  "name": "IBO PLAYER",
  "logo": "https://6a9bd0424edabae5e843df4b48b6f4c6.cdn.bubble.io/f1721051752402x571396282355654400/IBO%20player.png",
  "direct": true
 },
 {
  "id": "fun-play",
  "name": "FUNPLAY",
  "logo": "https://d690eca1cc598e984c14889e63f8a117.cdn.bubble.io/f1770060465712x620205257796674200/FunPlay.png",
  "direct": true
 },
 {
  "id": "qplay",
  "name": "QPLAY",
  "logo": "https://eelbsrenwvjazertgdok.supabase.co/storage/v1/object/public/ativeapp/app-detailsaacf3a8e-6546-4f48-9560-3922f03ebacf_app.jpg_1777471358463",
  "direct": true
 },
 {
  "id": "quick-player",
  "name": "QUICKPLAYER",
  "logo": "https://6a9bd0424edabae5e843df4b48b6f4c6.cdn.bubble.io/f1721052570238x388697695607973500/Quick%20Player.png",
  "direct": true
 },
 {
  "id": "quickpro",
  "name": "QUICKPRO",
  "logo": "https://eelbsrenwvjazertgdok.supabase.co/storage/v1/object/public/ativeapp/app-details09ff4ca7-1527-47ed-81c0-11d8e5cf2705_app.jpg_1777471412749",
  "direct": true
 },
 {
  "id": "big-player",
  "name": "BIG PLAYER",
  "logo": "https://eelbsrenwvjazertgdok.supabase.co/storage/v1/object/public/ativeapp/app-detailsc3b03288-15d4-4fc2-860d-c108e4f8c5d8_app.jpg_1777471281051",
  "direct": true
 },
 {
  "id": "playsim",
  "name": "PLAYSIM",
  "logo": "https://d690eca1cc598e984c14889e63f8a117.cdn.bubble.io/f1759352247758x565783423425087800/logo%20play%20sim%20redondo.png",
  "direct": true
 },
 {
  "id": "brasil-iptv",
  "name": "BRASIL IPTV",
  "logo": "https://eelbsrenwvjazertgdok.supabase.co/storage/v1/object/public/ativeapp/app-details1d7377d8-4025-4926-b3b5-920fff575a64_app_1790873286499.jpg",
  "direct": true
 },
 {
  "id": "hd-player",
  "name": "HD PLAYER",
  "logo": "https://d690eca1cc598e984c14889e63f8a117.cdn.bubble.io/f1744919758818x478316489166501500/hd%20player%20logo.png",
  "direct": true
 },
 {
  "id": "prime-iptv",
  "name": "PRIME IPTV",
  "logo": "https://6a9bd0424edabae5e843df4b48b6f4c6.cdn.bubble.io/f1721052016545x922004010863274500/IPTV%20PRO.png",
  "direct": true
 },
 {
  "id": "a-plus-player",
  "name": "A PLUS PLAYER",
  "logo": "https://6a9bd0424edabae5e843df4b48b6f4c6.cdn.bubble.io/f1721051046457x611743274930799900/A%20plus%20Player.png",
  "direct": false
 },
 {
  "id": "abe-player",
  "name": "ABE PLAYER",
  "logo": "https://6a9bd0424edabae5e843df4b48b6f4c6.cdn.bubble.io/f1721050902450x316736966586758800/Abe%20Player.png",
  "direct": true
 },
 {
  "id": "ai-player",
  "name": "AI PLAYER",
  "logo": "https://6a9bd0424edabae5e843df4b48b6f4c6.cdn.bubble.io/f1723251602177x693483188349244000/AI%20Player.png",
  "direct": false
 },
 {
  "id": "all-player",
  "name": "ALL PLAYER",
  "logo": "https://6a9bd0424edabae5e843df4b48b6f4c6.cdn.bubble.io/f1721050932569x389640334946730300/All%20Player.png",
  "direct": false
 },
 {
  "id": "arabisk-player",
  "name": "ARABISK PLAYER",
  "logo": "https://6a9bd0424edabae5e843df4b48b6f4c6.cdn.bubble.io/f1721051146040x728139835525482000/Arabisk%20Player.png",
  "direct": false
 },
 {
  "id": "assist-plus",
  "name": "ASSIST PLUS",
  "logo": assistPlusLogo.url,
  "direct": true
 },
 {
  "id": "bay-iptv",
  "name": "BAY IPTV",
  "logo": "https://6a9bd0424edabae5e843df4b48b6f4c6.cdn.bubble.io/f1721051166963x413214974482317500/Bay%20IPTV.png",
  "direct": false
 },
 {
  "id": "blink-player",
  "name": "BLINK PLAYER",
  "logo": "https://6a9bd0424edabae5e843df4b48b6f4c6.cdn.bubble.io/f1721051186836x163508151263530600/Blink%20Player.png",
  "direct": false
 },
 {
  "id": "bob-premium",
  "name": "BOB PREMIUM",
  "logo": bobPremiumLogo.url,
  "direct": true
 },
 {
  "id": "box-player",
  "name": "BOX PLAYER",
  "logo": boxPlayerLogo.url,
  "direct": true
 },
 {
  "id": "cap-player",
  "name": "CAP PLAYER",
  "logo": capPlayerLogo.url,
  "direct": true
 },
 {
  "id": "conectados-tv",
  "name": "CONECTADOS TV",
  "logo": "https://6a9bd0424edabae5e843df4b48b6f4c6.cdn.bubble.io/f1721051284706x566347819091828300/Conectados%20TV.png",
  "direct": false
 },
 {
  "id": "core-player",
  "name": "CORE PLAYER",
  "logo": "https://d690eca1cc598e984c14889e63f8a117.cdn.bubble.io/f1770060482466x327626556861685800/Core.png",
  "direct": true
 },
 {
  "id": "cr7-player",
  "name": "CR7 PLAYER",
  "logo": "https://d690eca1cc598e984c14889e63f8a117.cdn.bubble.io/f1758984874052x150483300996697500/cr7%20player%20logo.png",
  "direct": false
 },
 {
  "id": "dhub-iptv",
  "name": "DHUB IPTV",
  "logo": "https://6a9bd0424edabae5e843df4b48b6f4c6.cdn.bubble.io/f1721051307536x693323222025271400/DHUB%20IPTV.png",
  "direct": false
 },
 {
  "id": "diretv-play",
  "name": "DIRETV PLAY",
  "logo": "https://6a9bd0424edabae5e843df4b48b6f4c6.cdn.bubble.io/f1721051325099x759687638350333300/DIRETV%20PLAY.png",
  "direct": false
 },
 {
  "id": "dontv",
  "name": "DONTV",
  "logo": "https://6a9bd0424edabae5e843df4b48b6f4c6.cdn.bubble.io/f1721051397034x370313708796171840/DONTV.png",
  "direct": false
 },
 {
  "id": "dream-tv",
  "name": "DREAM TV",
  "logo": dreamTvLogo.url,
  "direct": true
 },
 {
  "id": "dtv-sol",
  "name": "DTV SOL",
  "logo": "https://6a9bd0424edabae5e843df4b48b6f4c6.cdn.bubble.io/f1721051434668x970607453153246200/DTV%20SOL.png",
  "direct": false
 },
 {
  "id": "duplextv-player",
  "name": "DUPLEXTV PLAYER",
  "logo": "https://6a9bd0424edabae5e843df4b48b6f4c6.cdn.bubble.io/f1721051493437x772463671427570000/Duplextv%20Player.png",
  "direct": false
 },
 {
  "id": "easy-player",
  "name": "EASY PLAYER",
  "logo": "https://6a9bd0424edabae5e843df4b48b6f4c6.cdn.bubble.io/f1721051509778x709761454654707600/Easy%20Player.png",
  "direct": false
 },
 {
  "id": "ego-iptv",
  "name": "EGO IPTV",
  "logo": "https://d690eca1cc598e984c14889e63f8a117.cdn.bubble.io/f1725590264404x706331250066290400/logo%20ego%20iptv.png",
  "direct": false
 },
 {
  "id": "enzo-player",
  "name": "ENZO PLAYER",
  "logo": "https://6a9bd0424edabae5e843df4b48b6f4c6.cdn.bubble.io/f1721051531392x393116887172270500/Enzo%20Player.png",
  "direct": false
 },
 {
  "id": "epic-play",
  "name": "EPIC PLAY",
  "logo": epicPlayLogo.url,
  "direct": false
 },
 {
  "id": "family-4k",
  "name": "FAMILY 4K",
  "logo": "https://6a9bd0424edabae5e843df4b48b6f4c6.cdn.bubble.io/f1721051547851x279329661305435000/Family%204k.png",
  "direct": false
 },
 {
  "id": "fast-player",
  "name": "FAST PLAYER",
  "logo": fastPlayerLogo.url,
  "direct": true
 },
 {
  "id": "fenix-player",
  "name": "FENIX PLAYER",
  "logo": "https://d690eca1cc598e984c14889e63f8a117.cdn.bubble.io/f1770060472703x510534599123249000/Fenix.png",
  "direct": false
 },
 {
  "id": "flix-pro-player",
  "name": "FLIX PRO PLAYER",
  "logo": flixProLogo.url,
  "direct": true
 },
 {
  "id": "flix-tv-play",
  "name": "FLIX TV PLAY",
  "logo": "https://6a9bd0424edabae5e843df4b48b6f4c6.cdn.bubble.io/f1721051564863x384957584046344640/Flix%20TV%20Play.png",
  "direct": false
 },
 {
  "id": "flixnet-player",
  "name": "FLIXNET PLAYER",
  "logo": flixnetLogo.url,
  "direct": true
 },
 {
  "id": "focox-play",
  "name": "FOCOX PLAY",
  "logo": focoxPlayLogo.url,
  "direct": true
 },
 {
  "id": "flixtra-player",
  "name": "FLIXTRA PLAYER",
  "logo": "https://6a9bd0424edabae5e843df4b48b6f4c6.cdn.bubble.io/f1721051633298x621734788587744400/Flixtra%20Player.png",
  "direct": false
 },
 {
  "id": "galaxy-tv",
  "name": "GALAXY TV",
  "logo": "https://6a9bd0424edabae5e843df4b48b6f4c6.cdn.bubble.io/f1721051657850x865249229920692600/Galaxy%20TV.png",
  "direct": false
 },
 {
  "id": "green-player",
  "name": "GREEN PLAYER",
  "logo": "https://6a9bd0424edabae5e843df4b48b6f4c6.cdn.bubble.io/f1721051679255x181881814474051700/Green%20Player.png",
  "direct": false
 },
 {
  "id": "home-iptv",
  "name": "HOME IPTV",
  "logo": "https://6a9bd0424edabae5e843df4b48b6f4c6.cdn.bubble.io/f1721051695763x945775664534517500/Home%20IPTV.png",
  "direct": false
 },
 {
  "id": "hushplay",
  "name": "HUSHPLAY",
  "logo": "https://6a9bd0424edabae5e843df4b48b6f4c6.cdn.bubble.io/f1721051710575x871999803634610600/HUSH%20Play.png",
  "direct": false
 },
 {
  "id": "ibo-player-pro",
  "name": "IBO PLAYER PRO",
  "logo": iboPlayerProLogo.url,
  "direct": true
 },
 {
  "id": "ibo-player-pro-ibosol",
  "name": "IBO PLAYER PRO (ibosol)",
  "logo": "https://d690eca1cc598e984c14889e63f8a117.cdn.bubble.io/f1753896368743x353610755216017900/logo%20ibo%20player%20pro%20%28ibosol%29.png",
  "direct": false
 },
 {
  "id": "ibo-pro-player",
  "name": "IBO PRO PLAYER",
  "logo": iboProPlayerLogo.url,
  "direct": true
 },
 {
  "id": "ibo-smarters",
  "name": "IBO SMARTERS PLAYER",
  "logo": iboSmartersLogo.url,
  "direct": true
 },
 {
  "id": "ibo-stb",
  "name": "IBO STB",
  "logo": "https://6a9bd0424edabae5e843df4b48b6f4c6.cdn.bubble.io/f1721051768415x624805648707815760/IBO%20STB.png",
  "direct": false
 },
 {
  "id": "ibo-xplayer",
  "name": "IBO XPLAYER",
  "logo": iboXPlayerLogo.url,
  "direct": true
 },
 {
  "id": "ibosol-player",
  "name": "IBOSOL PLAYER",
  "logo": "https://6a9bd0424edabae5e843df4b48b6f4c6.cdn.bubble.io/f1721051860135x122942457910691700/IBOSOL%20Player.png",
  "direct": false
 },
 {
  "id": "iboss-iptv",
  "name": "IBOSS IPTV",
  "logo": "https://6a9bd0424edabae5e843df4b48b6f4c6.cdn.bubble.io/f1721051876073x374755474547163500/Iboss%20IPTV.png",
  "direct": false
 },
 {
  "id": "ion-player",
  "name": "ION PLAYER",
  "logo": "https://6a9bd0424edabae5e843df4b48b6f4c6.cdn.bubble.io/f1721051908695x396385532099018800/ION%20Player.png",
  "direct": false
 },
 {
  "id": "iptv-4k",
  "name": "IPTV 4K",
  "logo": iptv4kLogo.url,
  "direct": true
 },
 {
  "id": "iptv-duplex-play",
  "name": "IPTV DUPLEX PLAY",
  "logo": duplexPlayLogo.url,
  "direct": true
 },
 {
  "id": "iptv-next",
  "name": "IPTV NEXT",
  "logo": "https://6a9bd0424edabae5e843df4b48b6f4c6.cdn.bubble.io/f1721052384860x504394842964573700/Next%20IPTV.png",
  "direct": false
 },
 {
  "id": "iptv-ott-player",
  "name": "IPTV OTT PLAYER",
  "logo": "https://6a9bd0424edabae5e843df4b48b6f4c6.cdn.bubble.io/f1721052478623x472472372386141700/OTT%20Player.png",
  "direct": true
 },
 {
  "id": "iptv-play",
  "name": "IPTV PLAY",
  "logo": iptvPlayLogo.url,
  "direct": true
 },
 {
  "id": "iptv-player",
  "name": "IPTV PLAYER",
  "logo": iptvPlayerLogo.url,
  "direct": true
 },
 {
  "id": "iptv-playerio",
  "name": "IPTV PLAYERIO",
  "logo": "https://6a9bd0424edabae5e843df4b48b6f4c6.cdn.bubble.io/f1721052519157x408794882284279300/PLAYERIO%20IPTV.png",
  "direct": true
 },
 {
  "id": "iptv-plus",
  "name": "IPTV PLUS",
  "logo": iptvPlusLogo.url,
  "direct": true
 },
 {
  "id": "iptv-pro",
  "name": "IPTV PRO",
  "logo": iptvProLogo.url,
  "direct": true
 },
 {
  "id": "iptv-smart-4k-player",
  "name": "IPTV SMART 4K PLAYER",
  "logo": "https://d690eca1cc598e984c14889e63f8a117.cdn.bubble.io/f1759423865266x420988491534132700/iptv%204k%20logo.png",
  "direct": false
 },
 {
  "id": "iptv-smarter-4k-player",
  "name": "IPTV SMARTER 4K PLAYER",
  "logo": "https://d690eca1cc598e984c14889e63f8a117.cdn.bubble.io/f1753470543814x561770429202620200/logo%20iptv%204k%209x.webp",
  "direct": false
 },
 {
  "id": "iptv-smarters",
  "name": "IPTV SMARTERS",
  "logo": "https://6a9bd0424edabae5e843df4b48b6f4c6.cdn.bubble.io/f1721052037413x857699985439963000/IPTV%20Smarters.png",
  "direct": false
 },
 {
  "id": "iptv-smarters-lite",
  "name": "IPTV SMARTERS LITE",
  "logo": "https://d690eca1cc598e984c14889e63f8a117.cdn.bubble.io/f1743797960361x643613383117105360/logo%20IPTV%20Smarters%20Lite.png",
  "direct": false
 },
 {
  "id": "iptviboplayer",
  "name": "IPTVIBOPLAYER",
  "logo": "https://d690eca1cc598e984c14889e63f8a117.cdn.bubble.io/f1762610995215x403405171491539460/logo%20iptviboplayer.png",
  "direct": false
 },
 {
  "id": "iptvsmartersplayer",
  "name": "IPTVSmartersPlayer",
  "logo": "https://d690eca1cc598e984c14889e63f8a117.cdn.bubble.io/f1746643462303x326281480046049860/logo%20iptvsmartersplayer.png",
  "direct": false
 },
 {
  "id": "itelsmarter-player",
  "name": "ITELSMARTER PLAYER",
  "logo": "https://6a9bd0424edabae5e843df4b48b6f4c6.cdn.bubble.io/f1721052065274x433410635408203900/ITELSMARTER%20Player.png",
  "direct": false
 },
 {
  "id": "kids-play",
  "name": "KIDS PLAY",
  "logo": "https://6a9bd0424edabae5e843df4b48b6f4c6.cdn.bubble.io/f1721052089752x142811792540279420/Kids%20Play.png",
  "direct": false
 },
 {
  "id": "king-4k",
  "name": "KING 4K",
  "logo": king4kLogo.url,
  "direct": true
 },
 {
  "id": "king-4k-ott-player",
  "name": "KING 4K OTT PLAYER",
  "logo": "https://6a9bd0424edabae5e843df4b48b6f4c6.cdn.bubble.io/f1721052114021x377736428063674400/King%204K%20OTT%20Player.png",
  "direct": false
 },
 {
  "id": "kiwi-4k-player",
  "name": "KIWI 4K PLAYER",
  "logo": "https://6a9bd0424edabae5e843df4b48b6f4c6.cdn.bubble.io/f1721052142558x100070800356189200/Kiwi%204K%20Player.png",
  "direct": false
 },
 {
  "id": "ktn",
  "name": "KTN",
  "logo": "https://6a9bd0424edabae5e843df4b48b6f4c6.cdn.bubble.io/f1721052159626x342943836369564740/KTN%20Play.png",
  "direct": false
 },
 {
  "id": "laxy-player",
  "name": "LAXY PLAYER",
  "logo": "https://6a9bd0424edabae5e843df4b48b6f4c6.cdn.bubble.io/f1721052202090x914314745979013800/Laxy%20Player.png",
  "direct": false
 },
 {
  "id": "lazer-play",
  "name": "LAZER PLAY",
  "logo": "https://6a9bd0424edabae5e843df4b48b6f4c6.cdn.bubble.io/f1721052225589x486866436326317100/Lazer%20play.png",
  "direct": false
 },
 {
  "id": "lumina-player",
  "name": "LUMINA PLAYER",
  "logo": "https://6a9bd0424edabae5e843df4b48b6f4c6.cdn.bubble.io/f1721052242398x512221699246549000/Lumina%20Player.png",
  "direct": false
 },
 {
  "id": "m3u-iptv-player",
  "name": "M3U IPTV PLAYER",
  "logo": "https://6a9bd0424edabae5e843df4b48b6f4c6.cdn.bubble.io/f1721052260217x596481489239866500/M3U%20iptv%20Player.png",
  "direct": false
 },
 {
  "id": "mac-media-player",
  "name": "MAC MEDIA PLAYER",
  "logo": "https://6a9bd0424edabae5e843df4b48b6f4c6.cdn.bubble.io/f1721052272641x916485543815428700/MAC%20Media%20Player.png",
  "direct": false
 },
 {
  "id": "magic-player",
  "name": "MAGIC PLAYER",
  "logo": "https://d690eca1cc598e984c14889e63f8a117.cdn.bubble.io/f1770060460896x445240717238748500/MagicPlayer.png",
  "direct": false
 },
 {
  "id": "max-media-player",
  "name": "MAX MEDIA PLAYER",
  "logo": "https://6a9bd0424edabae5e843df4b48b6f4c6.cdn.bubble.io/f1721052287362x933928093914494700/MAX%20Media%20Player.png",
  "direct": false
 },
 {
  "id": "mcv-player",
  "name": "MCV PLAYER",
  "logo": "https://6a9bd0424edabae5e843df4b48b6f4c6.cdn.bubble.io/f1721052304730x276744928250616260/MCV%20Player.png",
  "direct": false
 },
 {
  "id": "meta-player",
  "name": "META PLAYER",
  "logo": "https://6a9bd0424edabae5e843df4b48b6f4c6.cdn.bubble.io/f1721052317793x578404631174815900/META%20player.png",
  "direct": false
 },
 {
  "id": "mika-player",
  "name": "MIKA PLAYER",
  "logo": "https://6a9bd0424edabae5e843df4b48b6f4c6.cdn.bubble.io/f1721052331448x267101036767127800/MIKA%20Player.png",
  "direct": false
 },
 {
  "id": "miroplayer",
  "name": "MIROPLAYER",
  "logo": "https://6a9bd0424edabae5e843df4b48b6f4c6.cdn.bubble.io/f1721052350168x974086050614012200/Miro%20Player.png",
  "direct": false
 },
 {
  "id": "multi-play",
  "name": "MULTI PLAY",
  "logo": "https://6a9bd0424edabae5e843df4b48b6f4c6.cdn.bubble.io/f1721052364472x723872093512840200/Multi%20Play.png",
  "direct": false
 },
 {
  "id": "nubia-tv",
  "name": "NUBIA TV",
  "logo": "https://6a9bd0424edabae5e843df4b48b6f4c6.cdn.bubble.io/f1721052418771x151102318849391400/Nubia%20TV.png",
  "direct": false
 },
 {
  "id": "num-player",
  "name": "NUM PLAYER",
  "logo": "https://6a9bd0424edabae5e843df4b48b6f4c6.cdn.bubble.io/f1721052434699x424952061704299650/NUM%20Player.png",
  "direct": false
 },
 {
  "id": "ora-iptv-player",
  "name": "ORA IPTV PLAYER",
  "logo": "https://d690eca1cc598e984c14889e63f8a117.cdn.bubble.io/f1747326588728x789696412946658900/ora%20player%20logo%20ibosol.png",
  "direct": false
 },
 {
  "id": "ora-player",
  "name": "ORA PLAYER",
  "logo": "https://d690eca1cc598e984c14889e63f8a117.cdn.bubble.io/f1747326588728x789696412946658900/ora%20player%20logo%20ibosol.png",
  "direct": false
 },
 {
  "id": "ott-play",
  "name": "OTT PLAY",
  "logo": "https://6a9bd0424edabae5e843df4b48b6f4c6.cdn.bubble.io/f1721052478623x472472372386141700/OTT%20Player.png",
  "direct": false
 },
 {
  "id": "pop-player",
  "name": "POP PLAYER",
  "logo": "https://6a9bd0424edabae5e843df4b48b6f4c6.cdn.bubble.io/f1721052531409x730098091891788000/POP%20Player.png",
  "direct": false
 },
 {
  "id": "power-play",
  "name": "POWER PLAY",
  "logo": "https://d690eca1cc598e984c14889e63f8a117.cdn.bubble.io/f1766427486242x885211960279893800/logo%20power%20play%20aplicativo.png",
  "direct": false
 },
 {
  "id": "pro-player",
  "name": "PRO PLAYER",
  "logo": "https://d690eca1cc598e984c14889e63f8a117.cdn.bubble.io/f1725589914064x283077980063390700/logo%20pro%20player.png",
  "direct": false
 },
 {
  "id": "queen-tv",
  "name": "QUEEN TV",
  "logo": "https://6a9bd0424edabae5e843df4b48b6f4c6.cdn.bubble.io/f1721052543498x209444830084132300/Queen%20TV.png",
  "direct": false
 },
 {
  "id": "quick-play-black",
  "name": "QUICK PLAY BLACK",
  "logo": "https://6a9bd0424edabae5e843df4b48b6f4c6.cdn.bubble.io/f1721052558408x100342288999246240/Quick%20Play%20Black.png",
  "direct": false
 },
 {
  "id": "rivolut-player",
  "name": "RIVOLUT PLAYER",
  "logo": "https://6a9bd0424edabae5e843df4b48b6f4c6.cdn.bubble.io/f1721052629145x311271599715695170/Rivolut%20Player.png",
  "direct": false
 },
 {
  "id": "rv-player",
  "name": "RV PLAYER",
  "logo": "https://6a9bd0424edabae5e843df4b48b6f4c6.cdn.bubble.io/f1721052646590x310018264241522800/RV%20Player.png",
  "direct": false
 },
 {
  "id": "scandic-iptv-player",
  "name": "SCANDIC IPTV PLAYER",
  "logo": "https://6a9bd0424edabae5e843df4b48b6f4c6.cdn.bubble.io/f1721052661865x596671574712049700/SCANDIC%20IPTV%20Player.png",
  "direct": false
 },
 {
  "id": "simple-pro",
  "name": "SIMPLE PRO",
  "logo": "https://6a9bd0424edabae5e843df4b48b6f4c6.cdn.bubble.io/f1723251613549x297397176123974660/Simpe%20pro.png",
  "direct": false
 },
 {
  "id": "sky-play-plus",
  "name": "SKY PLAY PLUS",
  "logo": "https://6a9bd0424edabae5e843df4b48b6f4c6.cdn.bubble.io/f1721052696945x111240995637779120/SKY%20PLAY%20Plus.png",
  "direct": false
 },
 {
  "id": "smart-iptv-player",
  "name": "SMART IPTV PLAYER",
  "logo": smartIptvPlayerLogo.url,
  "direct": true
 },
 {
  "id": "smart-iptv-play",
  "name": "SMART IPTV PLAY",
  "logo": "https://6a9bd0424edabae5e843df4b48b6f4c6.cdn.bubble.io/f1721052710649x115277754693479120/SMART%20IPTV%20PLAY.png",
  "direct": false
 },
 {
  "id": "smart-live-tv",
  "name": "SMART LIVE TV",
  "logo": "https://d690eca1cc598e984c14889e63f8a117.cdn.bubble.io/f1770060448439x647847497084395600/SmartLive.png",
  "direct": false
 },
 {
  "id": "smarters-iptv-player",
  "name": "SMARTERS IPTV PLAYER",
  "logo": "https://d690eca1cc598e984c14889e63f8a117.cdn.bubble.io/f1743026938213x922945203643416000/IPTV%20SMARTERS%20PRO%20logo.png",
  "direct": false
 },
 {
  "id": "smarters-max",
  "name": "SMARTERS MAX",
  "logo": "https://d690eca1cc598e984c14889e63f8a117.cdn.bubble.io/f1735442812667x496289694910741570/SMARTERS%20MAX%20LOGO.png",
  "direct": false
 },
 {
  "id": "smartone-iptv",
  "name": "SMARTONE IPTV",
  "logo": "https://6a9bd0424edabae5e843df4b48b6f4c6.cdn.bubble.io/f1721052735413x517835630117172740/SMARTONE%20IPTV.png",
  "direct": false
 },
 {
  "id": "smartone-pro",
  "name": "SMARTONE PRO",
  "logo": "https://d690eca1cc598e984c14889e63f8a117.cdn.bubble.io/f1747244637203x939610909532203100/smartoneprotv%20logo.png",
  "direct": false
 },
 {
  "id": "sports-tv",
  "name": "SPORTS TV",
  "logo": "https://6a9bd0424edabae5e843df4b48b6f4c6.cdn.bubble.io/f1721052752369x432740517424903300/SPORTS%20TV.png",
  "direct": false
 },
 {
  "id": "star-iptv",
  "name": "STAR IPTV",
  "logo": "https://6a9bd0424edabae5e843df4b48b6f4c6.cdn.bubble.io/f1721052768642x844047213545935100/STAR%20IPTV.png",
  "direct": false
 },
 {
  "id": "super-play",
  "name": "SUPER PLAY",
  "logo": "https://d690eca1cc598e984c14889e63f8a117.cdn.bubble.io/f1759352514181x279972749056259600/logo%20super%20play%20redondo.png",
  "direct": false
 },
 {
  "id": "terry-iptv",
  "name": "TERRY IPTV",
  "logo": "https://6a9bd0424edabae5e843df4b48b6f4c6.cdn.bubble.io/f1721052785007x743301287557808000/TERRY%20IPTV.png",
  "direct": false
 },
 {
  "id": "terry-player",
  "name": "TERRY PLAYER",
  "logo": "https://6a9bd0424edabae5e843df4b48b6f4c6.cdn.bubble.io/f1721052805147x130055889167319580/TERRY%20Player.png",
  "direct": false
 },
 {
  "id": "tevis-tv",
  "name": "TEVIS TV",
  "logo": "https://6a9bd0424edabae5e843df4b48b6f4c6.cdn.bubble.io/f1721052819536x148473292408998880/TEVIS%20TV.png",
  "direct": false
 },
 {
  "id": "tivi-player",
  "name": "TIVI PLAYER",
  "logo": "https://6a9bd0424edabae5e843df4b48b6f4c6.cdn.bubble.io/f1721052833661x284454363892149280/TIVI%20Player.png",
  "direct": false
 },
 {
  "id": "tvip-player",
  "name": "TVIP PLAYER",
  "logo": "https://d690eca1cc598e984c14889e63f8a117.cdn.bubble.io/f1725590079296x358361968757235000/logo%20tvip%20player.png",
  "direct": false
 },
 {
  "id": "tvoyatv",
  "name": "TVOYATV",
  "logo": "https://6a9bd0424edabae5e843df4b48b6f4c6.cdn.bubble.io/f1721052867014x138777940354322340/TVOYATV.png",
  "direct": false
 },
 {
  "id": "uk-iptv-4k",
  "name": "UK IPTV 4K",
  "logo": "https://6a9bd0424edabae5e843df4b48b6f4c6.cdn.bubble.io/f1721052879108x468925888664670100/UK%20IPTV%204K.png",
  "direct": false
 },
 {
  "id": "ultra-player",
  "name": "ULTRA PLAYER",
  "logo": "https://d690eca1cc598e984c14889e63f8a117.cdn.bubble.io/f1753465399033x983002607294558000/logo%20ultra%20player.png",
  "direct": true
 },
 {
  "id": "untv-player",
  "name": "UNTV PLAYER",
  "logo": "https://6a9bd0424edabae5e843df4b48b6f4c6.cdn.bubble.io/f1721052896365x531770797489023360/UNTV%20Player.png",
  "direct": false
 },
 {
  "id": "vip",
  "name": "VIP",
  "logo": "https://6a9bd0424edabae5e843df4b48b6f4c6.cdn.bubble.io/f1721052915914x921894357524055700/VIP%20Player.png",
  "direct": false
 },
 {
  "id": "virginia-player",
  "name": "VIRGINIA PLAYER",
  "logo": "https://6a9bd0424edabae5e843df4b48b6f4c6.cdn.bubble.io/f1721052937364x867908660942959000/VIRGINIA%20TV.png",
  "direct": false
 },
 {
  "id": "vivo-player",
  "name": "VIVO PLAYER",
  "logo": "https://d690eca1cc598e984c14889e63f8a117.cdn.bubble.io/f1739565056263x245154835445506200/vivo%20player%20logo.png",
  "direct": false
 },
 {
  "id": "vizzion-play",
  "name": "VIZZION PLAY",
  "logo": "https://d690eca1cc598e984c14889e63f8a117.cdn.bubble.io/f1759352483410x524611148961167550/logo%20vizzion%20play%20redondo.png",
  "direct": false
 },
 {
  "id": "vu-player-pro",
  "name": "VU PLAYER PRO",
  "logo": vuPlayerLogo.url,
  "direct": true
 },
 {
  "id": "vux-player",
  "name": "VUX PLAYER",
  "logo": "https://6a9bd0424edabae5e843df4b48b6f4c6.cdn.bubble.io/f1721052980660x845924721174702100/VUX%20Player.png",
  "direct": false
 },
 {
  "id": "world-vision-iptv",
  "name": "WORLD VISION IPTV",
  "logo": "https://6a9bd0424edabae5e843df4b48b6f4c6.cdn.bubble.io/f1721052994927x414583102958695940/WORLD%20VISION%20IPTV.png",
  "direct": false
 },
 {
  "id": "xendly-4k-iptv-player",
  "name": "XENDLY 4K IPTV PLAYER",
  "logo": "https://d690eca1cc598e984c14889e63f8a117.cdn.bubble.io/f1753992741853x362099618219980500/logo%20xendly.webp",
  "direct": false
 },
 {
  "id": "xtreamuitv",
  "name": "XTREAMUITV",
  "logo": "https://6a9bd0424edabae5e843df4b48b6f4c6.cdn.bubble.io/f1721053011572x207524883572778100/XTREAMUITV.png",
  "direct": false
 },
 {
  "id": "you-tivi",
  "name": "YOU TIVI",
  "logo": "https://d690eca1cc598e984c14889e63f8a117.cdn.bubble.io/f1756865227146x341630310925061100/youtivi%20logo.webp",
  "direct": false
 },
 {
  "id": "zebra-player",
  "name": "ZEBRA PLAYER",
  "logo": "https://6a9bd0424edabae5e843df4b48b6f4c6.cdn.bubble.io/f1721053025484x709054204990360300/ZEBRA%20Player.png",
  "direct": false
 }
];


/** Apps with the upload API active. The rest stay in the catalog (saved clients still show them) but are hidden from pickers until re-enabled. */
export const enabledApps = () => APP_CATALOG.filter((a) => a.direct);

/** Apps whose sites require a human "Não sou um robô" check: lists are sent manually on the official site. */
export interface ManualApp { id: string; name: string; logo: string; site: string; /** The official site also asks for the Device Key. */ needsKey?: boolean }
export const MANUAL_APPS: ManualApp[] = [
  { id: "bob-pro", name: "BOB PRO", logo: bobProLogo.url, site: "https://bobprotv.com/mylist" },
  { id: "fun-play-pro", name: "FUN PLAY PRO", logo: funPlayProLogo.url, site: "https://funpro.my/", needsKey: true },
  { id: "duplecast-iptv", name: "DUPLECAST IPTV", logo: "https://6a9bd0424edabae5e843df4b48b6f4c6.cdn.bubble.io/f1721051456340x156278902758103070/Duplecast%20IPTV.png", site: "https://duplecast.com/plugin/duplecast/device_login/", needsKey: true },
  { id: "zuxo-player", name: "ZUXO PLAYER", logo: "https://d690eca1cc598e984c14889e63f8a117.cdn.bubble.io/f1770060472703x510534599123249000/Fenix.png", site: "https://zuxoplayer.com/playlist?lang=pt" },
];
export const findManualApp = (id: string) => MANUAL_APPS.find((a) => a.id === id);

/** Looks up any app, including manual-activation ones, so saved clients always show the right name and logo. */
export const findApp = (id: string): CatalogApp | undefined => {
  const a = APP_CATALOG.find((x) => x.id === id);
  if (a) return a;
  const m = findManualApp(id);
  return m ? { id: m.id, name: m.name, logo: m.logo, direct: false } : undefined;
};
