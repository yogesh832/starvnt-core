import React, { useEffect, useId, useRef, useState } from 'react';
import { Platform, Pressable, Share, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import * as Crypto from 'expo-crypto';
import { external } from '../api/runtime';
import { useSession } from '../auth/Session';
import { Button, Card, Choice, ErrorNotice, Field, Icon, Page, Stats, Txt, date, useAction, useResource } from '../ui';

const source = {
  ...external,
  async call() {
    const [growth, relationships, identity, notice] = await Promise.all([
      external.call('/customer/growth'),
      external.call('/customer/relationships'),
      external.call('/customer/customer-360'),
      external.call('/customer/privacy/notice'),
    ]);
    return { growth, relationships, identity, notice };
  },
};

function validCode(value: unknown) {
  return typeof value === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(value) ? value : '';
}

export function CustomerReferralHeader({ navigation }: { navigation: any }) {
  const { activeDomain, user } = useSession();
  const back = navigation.canGoBack();
  return <SafeAreaView edges={['top', 'left', 'right']} style={{ backgroundColor: '#111024' }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 59, paddingHorizontal: 9, gap: 6 }}>
      <Pressable accessibilityRole="button" accessibilityLabel={back ? 'Go back' : 'Home'}
        onPress={() => back ? navigation.goBack() : navigation.navigate(activeDomain === 'external' && user ? 'Main' : 'Landing')}
        style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={back ? 'arrow-back' : 'home-outline'} color="#fff" size={22} />
      </Pressable>
      <Icon name="star" color="#a962f7" size={29} />
      <View><Txt bold color="#fff" size={16}>STARVNT</Txt><Txt color="#ddd8ea" size={11}>Customer Referrals</Txt></View>
    </View>
  </SafeAreaView>;
}

export function CustomerReferral({ navigation, route, remember }: {
  navigation: any; route: any; remember: (code: string) => void;
}) {
  const { activeDomain, user, setActiveDomain } = useSession();
  const incoming = validCode(route.params?.code);
  const signedIn = activeDomain === 'external' && user?.accountType === 'CUSTOMER';
  if (signedIn) return <ReferralWorkspace incoming={incoming} />;
  return <Page title="Customer Referral">
    <ReferralBanner />
    {incoming ? <Card><Txt bold>Open your referral invitation</Txt>
      <Txt>Sign in to your STARVNT customer account to review and apply the code.</Txt>
      <Button title="Continue to customer sign-in" onPress={() => {
        remember(incoming);
        setActiveDomain('external');
        navigation.navigate('Auth', { mode: 'login' });
      }} />
    </Card> : <Txt muted>Open a referral invitation or sign in to find your referral code.</Txt>}
  </Page>;
}

function ReferralBanner() {
  const gradient = `referral${useId().replace(/[^a-z\d_-]/gi, '')}`;
  return <View style={styles.banner}>
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Svg width="100%" height="100%">
        <Defs><LinearGradient id={gradient} x1="0%" y1="0%" x2="100%" y2="100%">
          <Stop offset="0%" stopColor="#111024" /><Stop offset="100%" stopColor="#6528c5" />
        </LinearGradient></Defs>
        <Rect width="100%" height="100%" fill={`url(#${gradient})`} />
      </Svg>
    </View>
    <View style={{ flex: 1, gap: 4 }}>
      <Txt color="#fff" bold size={23}>Refer a friend</Txt>
      <Txt color="#f1e9ff" size={13}>Invite someone to plan their event on STARVNT.</Txt>
    </View>
    <Icon name="gift-outline" size={44} color="#e8c9ff" />
  </View>;
}

function ReferralWorkspace({ incoming }: { incoming: string }) {
  const resource = useResource(source, 'customer-referrals');
  const action = useAction();
  const [tab, setTab] = useState(incoming ? 'Apply code' : 'Overview');
  const [input, setInput] = useState(incoming);
  const [ownCode, setOwnCode] = useState('');
  const [message, setMessage] = useState('');
  const [readingNotice, setReadingNotice] = useState(false);
  const [phone, setPhone] = useState('');
  const [sentTo, setSentTo] = useState('');
  const [otp, setOtp] = useState('');
  const [resendAt, setResendAt] = useState(0);
  const [seconds, setSeconds] = useState(0);
  const consentIntent = useRef({ fingerprint: '', key: '' });
  const { growth, relationships, identity, notice } = resource.data;
  const consent = relationships?.consents?.find((row: any) => row.purpose === 'ECOSYSTEM' && row.scope === 'STARVNT' && row.channel === 'ALL');
  const eligible = identity?.mobileVerified && consent?.status === 'GRANTED' && !relationships?.privacy;
  const applied = relationships?.referral;
  useEffect(() => {
    if (incoming) { setInput(incoming); setTab('Apply code'); }
  }, [incoming]);
  useEffect(() => {
    if (!resendAt) return;
    const tick = () => setSeconds(Math.max(0, Math.ceil((resendAt - Date.now()) / 1000)));
    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [resendAt]);

  function run(task: () => Promise<void>) {
    setMessage('');
    void action.run(task);
  }

  async function saveConsent(status: 'GRANTED' | 'WITHDRAWN') {
    const revision = consent?.revision || 0;
    const fingerprint = JSON.stringify([status, notice.version, revision]);
    if (consentIntent.current.fingerprint !== fingerprint) {
      consentIntent.current = { fingerprint, key: Crypto.randomUUID() };
    }
    await external.call('/customer/privacy/consents', 'PUT', {
      purpose: 'ECOSYSTEM', channel: 'ALL', status,
      noticeVersion: notice.version, revision, idempotencyKey: consentIntent.current.key,
    });
    if (status === 'WITHDRAWN') setOwnCode('');
    setReadingNotice(false);
    await resource.refresh();
  }

  async function share() {
    const query = encodeURIComponent(ownCode);
    const url = Platform.OS === 'web' ? `${window.location.origin}/customer/referrals?code=${query}` : `starvnt://customer/referrals?code=${query}`;
    const text = `Plan your event on STARVNT. Referral code: ${ownCode}\n${url}`;
    if (Platform.OS !== 'web') { await Share.share({ message: text }); return; }
    if (navigator.share) {
      try { await navigator.share({ text }); }
      catch (error) { if ((error as Error).name !== 'AbortError') throw error; }
    } else if (navigator.clipboard) {
      await navigator.clipboard.writeText(text);
      setMessage('Referral invitation copied.');
    } else {
      setMessage('Select the code to copy it and share it with your friend.');
    }
  }

  return <Page {...resource} title="Customer Referral">
    <ReferralBanner />
    <Choice label="Referral programme" value={tab} values={['Overview', 'Apply code', 'How it works']} onChange={setTab} />
    <ErrorNotice message={action.error} />
    {!!message && <Txt bold size={13} style={{ marginVertical: 4 }}>{message}</Txt>}
    {tab === 'Overview' && <>
      {growth?.referrals && <Stats items={[
        ['Attributed referrals', growth.referrals.attributed],
        ['Referred customers with a verified booking', growth.referrals.convertedCustomers],
      ]} />}
      {eligible && <Card><Txt bold>My referral invitation</Txt>
        {!ownCode ? <Button title="Get my referral code" busy={action.busy} onPress={() => run(async () => {
          const result = await external.call('/customer/referrals/code', 'POST', {});
          const code = validCode(result.code);
          if (!code) throw new Error('Your referral code is currently unavailable.');
          setOwnCode(code);
        })} /> : <>
          <Field label="My referral code" value={ownCode} editable={false} />
          <Button title="Share referral invitation" busy={action.busy} onPress={() => run(share)} />
        </>}
      </Card>}
    </>}
    {tab === 'Apply code' && (applied ? <Card><Txt bold>Referral recorded</Txt>
      <Txt>Applied on {date(applied.createdAt)}.</Txt>
    </Card> : <Card>
      <Field label="Referral code from a friend" value={input} onChangeText={setInput} maxLength={64} autoCapitalize="none"
        editable={!action.busy} />
      <Button title="Apply referral code" disabled={!eligible || !validCode(input.trim())} busy={action.busy}
        onPress={() => run(async () => {
          await external.call('/customer/referrals/attribute', 'POST', { code: input.trim() });
          setInput('');
          setMessage('Referral source recorded.');
          await resource.refresh();
        })} />
    </Card>)}
    {tab === 'How it works' && <Card>
      <Txt bold>Share your code</Txt><Txt>Send your invitation to someone planning an event.</Txt>
      <Txt bold>Apply it before booking</Txt><Txt>Your friend applies the code before their first confirmed booking. Both accounts need a verified mobile and ecosystem permission.</Txt>
      <Txt bold>Follow verified bookings</Txt><Txt>Referral conversion appears after STARVNT verifies payment on a linked confirmed booking. Rewards and payouts are currently unavailable.</Txt>
      {eligible && <Button title="Withdraw ecosystem permission" secondary busy={action.busy} disabled={!notice?.version}
        onPress={() => run(() => saveConsent('WITHDRAWN'))} />}
    </Card>}
    {tab !== 'How it works' && !eligible && <Card>
      <Txt bold>Referral eligibility</Txt>
      {relationships?.privacy ? <Txt>Referrals are unavailable while your privacy request is active.</Txt> :
        !identity?.mobileVerified ? <>
          <Txt>Verify the mobile number on your STARVNT customer account to enable referrals.</Txt>
          <Field label="Mobile number" keyboardType="phone-pad" autoComplete="tel" maxLength={24}
            value={phone} onChangeText={value => { setPhone(value); setSentTo(''); setOtp(''); }} editable={!action.busy} />
          <Button title={seconds ? `Send again in ${seconds}s` : 'Send verification code'} busy={action.busy}
            disabled={seconds > 0 || !/^\+?\d{8,15}$/.test(phone.replace(/[\s()-]/g, ''))}
            onPress={() => run(async () => {
              const number = phone.replace(/[\s()-]/g, '');
              await external.call('/auth/otp/send', 'POST', { phone: number, accountType: 'CUSTOMER' });
              setSentTo(number);
              setOtp('');
              setResendAt(Date.now() + 60000);
            })} />
          {!!sentTo && <>
            <Field label="Verification code" value={otp} onChangeText={setOtp} keyboardType="number-pad" maxLength={6}
              autoComplete="sms-otp" editable={!action.busy} />
            <Button title="Verify mobile" busy={action.busy} disabled={!/^\d{6}$/.test(otp)}
              onPress={() => run(async () => {
                await external.call('/customer/identity/mobile/verify', 'POST', { phone: sentTo, otp });
                setSentTo('');
                setOtp('');
                await resource.refresh();
              })} />
          </>}
        </> :
          <>
            <Txt>Enable ecosystem permission to use referrals.</Txt>
            {!readingNotice && <Button title="Review ecosystem permission" secondary onPress={() => setReadingNotice(true)} />}
            {readingNotice && <>
              <Txt size={13}>{notice?.text}</Txt>
              <Button title="Enable ecosystem permission" disabled={!notice?.version} busy={action.busy}
                onPress={() => run(() => saveConsent('GRANTED'))} />
            </>}
          </>}
    </Card>}
  </Page>;
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 17,
    overflow: 'hidden', backgroundColor: '#161329', padding: 17,
  },
});
