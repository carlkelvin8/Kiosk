# Pag-setup ng kiosk device (Android)

Gabay ito para sa staff na magse-setup ng bagong Android kiosk para sa Hairapp AI.
Ang layunin: bukas lagi ang app, hindi makalabas ang customer, at kusang bumabalik ang app kapag may problema.

**Kiosk URL:** `https://kiosk-seven-vert.vercel.app/`

---

## Dalawang patong ng proteksyon

1. **Ang kiosk browser** (Fully Kiosk Browser): ito ang nagla-lock ng buong device. Wala nang home button, notification bar, o ibang app.
2. **Ang app mismo** (naka-build na sa code, gumagana sa kahit anong browser):
   - walang long-press menu, pinch zoom, back button o reload shortcut;
   - nagfu-full screen sa unang pindot;
   - hindi namamatay ang screen (Wake Lock);
   - kusang nagre-reload, pero **lamang kapag nasa Welcome screen at walang customer**, kapag:
     - sunod-sunod ang error (5 sa loob ng 1 minuto),
     - bumalik ang internet pagkatapos ng 20 segundo o higit pang offline,
     - may bagong version na na-deploy (tinitingnan bawat 10 minuto),
     - alas-3 ng madaling-araw, isang beses kada gabi;
   - kapag nag-crash ang screen, "Restarting…" ang lalabas at magre-restart ito pagkalipas ng 4 na segundo;
   - kapag walang internet, may pulang banner sa itaas.

Para sa staff o support na kailangang mag-debug: idagdag ang `?unlock=1` sa URL para patayin ang lockdown ng app, at `?debug=1` para makita ang camera info.

---

## A. Fully Kiosk Browser (inirerekomenda)

> Paalala: ang mga pangalan ng setting sa ibaba ay mula sa Fully Kiosk Browser; puwedeng bahagyang iba ang pagkakasulat depende sa version.
> Ang **Kiosk Mode** at **Remote Admin** ay mga feature ng **Fully Kiosk PLUS** (bayad na license kada device). Tingnan ang presyo sa fully-kiosk.com.

1. I-install ang **Fully Kiosk Browser** mula sa Google Play.
2. Buksan ito at ibigay ang permissions na hihingin nito, lalo na ang **Camera**.
3. Pumunta sa **Settings** (swipe mula sa kaliwang gilid, o ang menu).

### Web Content Settings
- **Start URL:** `https://kiosk-seven-vert.vercel.app/`
- **Enable Webcam Access:** ON
- **Enable Microphone Access:** OFF (hindi kailangan)
- **Autoplay Videos:** ON

### Web Browsing Settings
- **Enable Pull to Refresh:** **OFF**, para hindi aksidenteng ma-reload habang may customer.
- **Enable Back Button:** OFF
- **Open URL in other apps / new windows:** OFF

### Web Auto Reload
- **Reload on Network Reconnect:** ON
- **Reload after Page Error:** ON (kung meron sa version mo)
- **Auto Reload on Idle:** OFF. Ang app na mismo ang bumabalik sa Welcome screen kapag walang galaw.

### Device Management
- **Keep Screen On:** ON
- **Launch on Boot:** ON, para bumukas agad ang app pagbukas ng device.
- **Screen Orientation:** hayaang naka-auto. Gumagana ang app sa portrait at landscape.

### Kiosk Mode (PLUS)
- **Enable Kiosk Mode:** ON
- **Kiosk Exit PIN:** ang staff ang maglalagay. **Huwag gamitin ang staff PIN ng app**, at huwag isulat sa device.
- **Disable Status Bar / Disable Home Button / Disable Recent Apps:** ON

### Remote Administration (PLUS, opsyonal)
- Para ma-check o ma-reload ang kiosk mula sa ibang device sa parehong network. Ang staff ang magse-set ng password.

### Unang pagbukas
- Sa unang pagbukas, kusang ise-setup ng app ang sarili nito ("Setting up this kiosk…").
- Pumunta sa Scan screen at **payagan ang camera** kapag hiningi.

---

## B. Kapag walang Fully Kiosk: Chrome + Screen pinning (libre)

1. Buksan ang kiosk URL sa **Google Chrome**.
2. Menu (⋮) → **Add to Home screen / Install app**. Magbubukas ito nang full screen.
3. Sa Android **Settings → Security → App pinning / Screen pinning**, i-on.
4. Buksan ang Hairapp mula sa home screen, pumunta sa Recent Apps, pindutin ang icon ng app → **Pin**.
5. Sa **Settings → Display**, itaas ang **Screen timeout** sa pinakamatagal (may Wake Lock din ang app).

Kulang ito kumpara sa Fully: hindi kusang bubukas ang app pag-restart ng device, at puwedeng ma-unpin ng customer kung alam nila ang gesture.

---

## Camera: mahalagang paalala

Ang USB camera ay gagana lang kung **nakikita ito ng Android camera system**. Sa ilang kiosk, gumagana ang USB camera sa sariling Camera app ng device pero **hindi sa Chrome o sa Fully** (pareho silang gumagamit ng Android WebView o Chrome engine).

Paano malalaman: buksan ang `…/?debug=1`, pumunta sa Scan, at tingnan ang **videoinput devices**. Kung wala ang USB camera doon, kailangan ng ibang camera, ibang device, o native app na direktang nagbabasa ng USB (UVC) camera.

---

## Checklist bago gamitin ng customer

- [ ] Bumubukas ang app pagbukas ng device
- [ ] Hindi makalabas gamit ang back, home o notification bar
- [ ] Gumagana ang camera at may berdeng "Perfect. Tap to capture"
- [ ] Gumagana ang preview, print at QR code
- [ ] Patayin ang Wi-Fi nang 30 segundo at buksan ulit: may pulang banner, tapos bumabalik ang app
- [ ] Nakalagay ang tamang DPO contact sa Privacy notice ("Read the full privacy notice")
