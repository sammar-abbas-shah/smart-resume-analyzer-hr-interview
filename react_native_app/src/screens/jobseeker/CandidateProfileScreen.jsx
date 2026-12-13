import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppConstants } from '../../config/constants';
import { ApiService } from '../../services/apiService';
import { AppColors } from '../../theme/appTheme';
import { logErrors, splitCsv, tryParseDouble } from '../../utils/async';
import T from '../../components/AppText';
import { ElevatedButton, OutlinedButton } from '../../components/Buttons';
import { LoadingCenter } from '../../components/Feedback';
import { Dropdown, TextField } from '../../components/Inputs';
import { Gap } from '../../components/Layout';
import {
  InfoBanner,
  KeyValueRow,
  MultiSelectSkillsField,
  SectionCard,
  joinList,
} from '../../components/ui';

/** _f(label, ctrl, maxLines) helper */
function F({ label, value, onChangeText, maxLines = 1, keyboardType }) {
  return (
    <View style={styles.fBlock}>
      <TextField
        value={value}
        onChangeText={onChangeText}
        label={label}
        maxLines={maxLines}
        keyboardType={keyboardType}
      />
    </View>
  );
}

/** Converted from flutter_app/lib/screens/jobseeker/candidate_profile_screen.dart */
export default function CandidateProfileScreen() {
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [msg, setMsg] = useState(null);

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [qual, setQual] = useState('');
  const [subj, setSubj] = useState('');
  const [uni, setUni] = useState('');
  const [selectedUni, setSelectedUni] = useState(null);
  const [grad, setGrad] = useState('');
  const [expYears, setExpYears] = useState('');
  const [workExp, setWorkExp] = useState('');
  const [selectedSkills, setSelectedSkills] = useState([]);
  const [certs, setCerts] = useState('');
  const [projects, setProjects] = useState('');

  const load = useCallback(
    () =>
      logErrors(async () => {
        setLoading(true);
        try {
          const res = await ApiService.get('/api/profile');
          const p = res.profile ?? {};
          const u = p.university ?? '';
          setName(p.full_name ?? '');
          setPhone(p.phone ?? '');
          setQual(p.qualification ?? '');
          setSubj(p.subject ?? '');
          setUni(u);
          setSelectedUni(
            AppConstants.universityNames.includes(u)
              ? u
              : u.length > 0
              ? 'Other (Custom)'
              : null,
          );
          setGrad(p.graduation_year ?? '');
          setExpYears(String(p.experience_years ?? 0));
          setWorkExp(p.work_experience ?? '');
          setSelectedSkills(
            Array.isArray(p.skills) ? p.skills.map(String) : [],
          );
          setCerts(joinList(p.certifications));
          setProjects(joinList(p.projects));
          setProfile(p);
        } finally {
          setLoading(false);
        }
      }),
    [],
  );

  useEffect(() => {
    load();
  }, [load]);

  const save = () =>
    logErrors(async () => {
      const res = await ApiService.put('/api/profile', {
        full_name: name.trim(),
        phone: phone.trim(),
        qualification: qual.trim(),
        subject: subj.trim(),
        university:
          selectedUni != null && selectedUni !== 'Other (Custom)'
            ? selectedUni
            : uni.trim(),
        graduation_year: grad.trim(),
        experience_years: tryParseDouble(expYears) ?? 0,
        work_experience: workExp.trim(),
        skills: selectedSkills,
        certifications: splitCsv(certs),
        projects: splitCsv(projects),
      });
      setProfile(res.profile ?? {});
      setEditing(false);
      setMsg(res.message ?? null);
    });

  if (loading) {
    return <LoadingCenter padding={32} />;
  }
  const p = profile ?? {};
  const cvFile = String(p.cv_filename ?? '');

  return (
    <View>
      <T style={styles.h23}>
        {editing ? 'Edit profile' : p.full_name ?? 'My profile'}
      </T>
      <T style={styles.muted}>{p.email ?? ''}</T>
      <Gap h={14} />
      {msg != null ? (
        <>
          <InfoBanner text={msg} />
          <Gap h={12} />
        </>
      ) : null}
      {editing ? (
        <SectionCard>
          <F label="Full Name" value={name} onChangeText={setName} />
          <F
            label="Phone Number"
            value={phone}
            onChangeText={setPhone}
            keyboardType="phone-pad"
          />
          <F label="Qualification" value={qual} onChangeText={setQual} />
          <F label="Subject / Degree" value={subj} onChangeText={setSubj} />
          <View style={styles.fBlock}>
            <Dropdown
              label="University / Institution"
              value={selectedUni}
              items={AppConstants.universityNames}
              onChange={v => {
                setSelectedUni(v);
                if (v != null && v !== 'Other (Custom)') {
                  setUni(v);
                }
              }}
            />
          </View>
          {selectedUni === 'Other (Custom)' ? (
            <F
              label="Custom University / Institution"
              value={uni}
              onChangeText={setUni}
            />
          ) : null}
          <F label="Graduation Year" value={grad} onChangeText={setGrad} />
          <F
            label="Years of Experience"
            value={expYears}
            onChangeText={setExpYears}
          />
          <F
            label="Work Experience Summary"
            value={workExp}
            onChangeText={setWorkExp}
            maxLines={2}
          />
          <MultiSelectSkillsField
            label="Skills (select multiple)"
            options={AppConstants.skillOptions}
            selected={selectedSkills}
            onChanged={list => setSelectedSkills([...list])}
          />
          <F
            label="Certifications (comma separated)"
            value={certs}
            onChangeText={setCerts}
          />
          <F
            label="Projects (comma separated)"
            value={projects}
            onChangeText={setProjects}
          />
          <Gap h={10} />
          <View style={styles.row}>
            <ElevatedButton
              style={styles.flex}
              label="Save changes"
              onPress={save}
            />
            <Gap w={10} />
            <OutlinedButton
              style={styles.flex}
              label="Cancel"
              onPress={() => setEditing(false)}
            />
          </View>
        </SectionCard>
      ) : (
        <>
          <SectionCard padding={0}>
            <KeyValueRow label="Email" value={p.email ?? ''} />
            <KeyValueRow label="Phone" value={p.phone ?? ''} />
            <KeyValueRow label="Qualification" value={p.qualification ?? ''} />
            <KeyValueRow label="Subject / Degree" value={p.subject ?? ''} />
            <KeyValueRow label="University" value={p.university ?? ''} />
            <KeyValueRow
              label="Graduation Year"
              value={p.graduation_year ?? ''}
            />
            <KeyValueRow
              label="Experience"
              value={`${p.experience_years ?? 0} years`}
            />
            <KeyValueRow
              label="Work Experience"
              value={p.work_experience ?? ''}
            />
            <KeyValueRow label="Skills" value={joinList(p.skills)} />
            <KeyValueRow
              label="Certifications"
              value={joinList(p.certifications)}
            />
            <KeyValueRow label="Projects" value={joinList(p.projects)} />
            <KeyValueRow
              label="Uploaded CV"
              value={cvFile.length === 0 ? 'None uploaded' : cvFile}
            />
          </SectionCard>
          <Gap h={14} />
          <ElevatedButton
            style={styles.start}
            label="Edit profile"
            onPress={() => setEditing(true)}
          />
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center' },
  start: { alignSelf: 'flex-start' },
  h23: { fontSize: 23, fontWeight: '700' },
  muted: { color: AppColors.textSecondary },
  fBlock: { marginBottom: 12 },
});
