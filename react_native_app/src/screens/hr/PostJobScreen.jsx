import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useAuth } from '../../context/AuthContext';
import { AppConstants } from '../../config/constants';
import { restrictedInstitutionToJson } from '../../models/models';
import { ApiService, errorMessage } from '../../services/apiService';
import { AppColors } from '../../theme/appTheme';
import { splitCsv } from '../../utils/async';
import T from '../../components/AppText';
import {
  ElevatedButton,
  OutlinedButton,
  TextButton,
} from '../../components/Buttons';
import { InputChip, Wrap } from '../../components/Chips';
import { Dropdown, FieldLabel, TextField } from '../../components/Inputs';
import { Gap, ListTile } from '../../components/Layout';
import {
  InfoBanner,
  MultiSelectSkillsField,
  SectionCard,
} from '../../components/ui';

/** _field(label, ctrl, hint, maxLines) helper from the Flutter screen */
function Field({ label, value, onChangeText, hint, maxLines = 1 }) {
  return (
    <View style={styles.fieldBlock}>
      <FieldLabel>{label}</FieldLabel>
      <TextField
        value={value}
        onChangeText={onChangeText}
        hint={hint}
        maxLines={maxLines}
      />
    </View>
  );
}

function initialFromJob(j) {
  const init = {
    title: '',
    company: '',
    desc: '',
    loc: '',
    salary: '',
    deadline: '2026-12-31',
    skills: [],
    certs: '',
    otherReq: '',
    customQual: '',
    customSubj: '',
    customAge: '',
    requiredUniversities: [],
    employmentType: 'Full-time',
    qualification: "Bachelor's Degree",
    subject: 'BS Computer Science',
    experience: '1–2 Years',
    gender: 'Any',
    ageRange: 'Any',
    restricted: [],
  };
  if (!j) {
    return init;
  }
  init.title = j.title;
  init.company = j.companyName;
  init.desc = j.description;
  init.loc = j.location;
  init.salary = j.salaryRange;
  init.deadline = j.deadline;
  init.skills = [...j.requiredSkills];
  init.certs = j.requiredCertifications.join(', ');
  init.otherReq = j.otherRequirements;
  init.employmentType = AppConstants.employmentTypes.includes(j.employmentType)
    ? j.employmentType
    : 'Full-time';
  if (AppConstants.qualificationLevels.includes(j.requiredQualification)) {
    init.qualification = j.requiredQualification;
  } else {
    init.qualification = 'Other';
    init.customQual = j.requiredQualification;
  }
  const subjList = AppConstants.qualificationSubjects[init.qualification] ?? [
    'Other',
  ];
  if (subjList.includes(j.requiredSubject)) {
    init.subject = j.requiredSubject;
  } else {
    init.subject = 'Other';
    init.customSubj = j.requiredSubject;
  }
  init.experience = AppConstants.experienceOptions.includes(
    j.requiredExperience,
  )
    ? j.requiredExperience
    : '1–2 Years';
  init.gender = AppConstants.genderOptions.includes(j.requiredGender)
    ? j.requiredGender
    : 'Any';
  if (AppConstants.ageRangeOptions.includes(j.requiredAge)) {
    init.ageRange = j.requiredAge;
  } else {
    init.ageRange = 'Custom';
    init.customAge = j.requiredAge;
  }
  init.requiredUniversities = [...j.requiredUniversities];
  init.restricted = [...j.restrictedInstitutions];
  return init;
}

/** Converted from flutter_app/lib/screens/hr/post_job_screen.dart */
export default function PostJobScreen({
  existingJob = null,
  onSaved,
  onCancel,
}) {
  const auth = useAuth();
  const [init] = useState(() => initialFromJob(existingJob));

  const [title, setTitle] = useState(init.title);
  const [company, setCompany] = useState(init.company);
  const [desc, setDesc] = useState(init.desc);
  const [loc, setLoc] = useState(init.loc);
  const [salary, setSalary] = useState(init.salary);
  const [deadline, setDeadline] = useState(init.deadline);
  const [selectedSkills, setSelectedSkills] = useState(init.skills);
  const [certs, setCerts] = useState(init.certs);
  const [otherReq, setOtherReq] = useState(init.otherReq);
  const [customQual, setCustomQual] = useState(init.customQual);
  const [customSubj, setCustomSubj] = useState(init.customSubj);
  const [customAge, setCustomAge] = useState(init.customAge);

  // University dropdowns (Required & Restricted)
  const [selectedReqUni, setSelectedReqUni] = useState(null);
  const [customReqUni, setCustomReqUni] = useState('');
  const [requiredUniversities, setRequiredUniversities] = useState(
    init.requiredUniversities,
  );

  const [selectedRestrictedUni, setSelectedRestrictedUni] = useState(null);
  const [instName, setInstName] = useState('');
  const [instLoc, setInstLoc] = useState('');
  const [instReason, setInstReason] = useState('');

  const [employmentType, setEmploymentType] = useState(init.employmentType);
  const [qualification, setQualification] = useState(init.qualification);
  const [subject, setSubject] = useState(init.subject);
  const [experience, setExperience] = useState(init.experience);
  const [gender, setGender] = useState(init.gender);
  const [ageRange, setAgeRange] = useState(init.ageRange);
  const [restricted, setRestricted] = useState(init.restricted);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  // WidgetsBinding.instance.addPostFrameCallback -> default the company name to the HR's company
  useEffect(() => {
    const co = auth.user?.companyName ?? '';
    if (co.length > 0) {
      setCompany(prev => (prev.length === 0 ? co : prev));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const subjectOptions = AppConstants.qualificationSubjects[qualification] ?? [
    'Other',
  ];
  const subjectEff = subjectOptions.includes(subject)
    ? subject
    : subjectOptions[0];

  // Hide already-required universities from the Restricted dropdown (Screen 46)
  const restrictedUniOptions = AppConstants.universityNames.filter(
    u => u === 'Other (Custom)' || !requiredUniversities.includes(u),
  );
  const restrictedSel =
    selectedRestrictedUni != null &&
    !restrictedUniOptions.includes(selectedRestrictedUni)
      ? null
      : selectedRestrictedUni;

  const onQualificationChanged = val => {
    if (val == null) {
      return;
    }
    setQualification(val);
    const subjects = AppConstants.qualificationSubjects[val] ?? ['Other'];
    setSubject(subjects[0]);
  };

  const addRequiredUniversity = () => {
    const name =
      selectedReqUni === 'Other (Custom)'
        ? customReqUni.trim()
        : (selectedReqUni ?? '').trim();
    if (name.length === 0 || requiredUniversities.includes(name)) {
      return;
    }
    setRequiredUniversities(prev => [...prev, name]);
    // Remove from restricted if it was there
    setRestricted(prev =>
      prev.filter(r => r.institutionName.toLowerCase() !== name.toLowerCase()),
    );
    if (restrictedSel === name) {
      setSelectedRestrictedUni(null);
    }
    setCustomReqUni('');
  };

  const onRestrictedUniSelected = val => {
    setSelectedRestrictedUni(val);
    if (val != null && val !== 'Other (Custom)') {
      setInstName(val);
      const match = AppConstants.pakistanUniversities.find(u => u.name === val);
      if (match) {
        setInstLoc(match.city ?? '');
      }
    } else {
      setInstName('');
      setInstLoc('');
    }
  };

  const addRestrictedInstitution = () => {
    const name =
      restrictedSel === 'Other (Custom)' || restrictedSel == null
        ? instName.trim()
        : restrictedSel.trim();
    if (name.length === 0) {
      return;
    }
    if (
      restricted.some(
        r => r.institutionName.toLowerCase() === name.toLowerCase(),
      )
    ) {
      return;
    }
    setRestricted(prev => [
      ...prev,
      {
        institutionName: name,
        location: instLoc.trim(),
        reason:
          instReason.trim().length === 0
            ? 'Company recruitment policy verification required.'
            : instReason.trim(),
      },
    ]);
    setSelectedRestrictedUni(null);
    setInstName('');
    setInstLoc('');
    setInstReason('');
  };

  const saveJob = async status => {
    setError(null);
    setSaving(true);
    const finalQual =
      qualification === 'Other' ? customQual.trim() : qualification;
    const finalSubj = subjectEff === 'Other' ? customSubj.trim() : subjectEff;
    const finalAge =
      ageRange === 'Custom'
        ? customAge.trim().length === 0
          ? 'Any'
          : customAge.trim()
        : ageRange;

    if (
      title.trim().length === 0 ||
      company.trim().length === 0 ||
      finalQual.length === 0 ||
      finalSubj.length === 0
    ) {
      setError(
        'Please fill Job Title, Company Name, Required Qualification, and Required Subject.',
      );
      setSaving(false);
      return;
    }

    const payload = {
      title: title.trim(),
      company_name: company.trim(),
      description: desc.trim(),
      location: loc.trim().length === 0 ? 'Islamabad' : loc.trim(),
      employment_type: employmentType,
      salary_range: salary.trim(),
      deadline: deadline.trim(),
      required_skills: selectedSkills,
      required_certifications: splitCsv(certs),
      required_qualification: finalQual,
      required_subject: finalSubj,
      required_experience: experience,
      required_gender: gender,
      required_age: finalAge,
      other_requirements: otherReq.trim(),
      required_universities: requiredUniversities,
      restricted_institutions: restricted.map(restrictedInstitutionToJson),
      status,
    };

    try {
      if (existingJob != null) {
        await ApiService.put(`/api/jobs/${existingJob.id}`, payload);
      } else {
        await ApiService.post('/api/jobs', payload);
      }
      onSaved();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <View>
      <T style={styles.h23}>
        {existingJob != null ? 'Edit job listing' : 'Post a new job'}
      </T>
      <Gap h={4} />
      <T style={styles.muted135}>
        All job requirements defined here automatically power the AI CV
        Analyzer.
      </T>
      <Gap h={16} />
      {error != null ? (
        <>
          <InfoBanner text={error} tone="danger" />
          <Gap h={12} />
        </>
      ) : null}

      {/* Section A: Basic Job Information */}
      <SectionCard title="A. Basic Job Information">
        <Field
          label="Job Title"
          value={title}
          onChangeText={setTitle}
          hint="e.g. Junior Web Developer"
        />
        <Field
          label="Company Name"
          value={company}
          onChangeText={setCompany}
          hint="e.g. TechLogix"
        />
        <Field
          label="Job Description"
          value={desc}
          onChangeText={setDesc}
          hint="Describe responsibilities and expectations"
          maxLines={3}
        />
        <Field
          label="Job Location"
          value={loc}
          onChangeText={setLoc}
          hint="e.g. Islamabad / Rawalpindi"
        />
        <FieldLabel>Employment Type</FieldLabel>
        <Dropdown
          value={employmentType}
          items={AppConstants.employmentTypes}
          onChange={v => setEmploymentType(v ?? 'Full-time')}
        />
        <Gap h={12} />
        <Field
          label="Salary Range"
          value={salary}
          onChangeText={setSalary}
          hint="e.g. PKR 80,000–120,000"
        />
        <Field
          label="Application Deadline"
          value={deadline}
          onChangeText={setDeadline}
          hint="YYYY-MM-DD"
        />
        <MultiSelectSkillsField
          label="Required Skills (select multiple)"
          options={AppConstants.skillOptions}
          selected={selectedSkills}
          onChanged={list => setSelectedSkills([...list])}
        />
        <Field
          label="Required Certifications (optional, comma separated)"
          value={certs}
          onChangeText={setCerts}
          hint="AWS Certified, Meta Front-End"
        />
      </SectionCard>
      <Gap h={16} />

      {/* Sections B, C, D: Qualification, Dynamic Subject, Experience, Gender & Age */}
      <SectionCard
        title={'B–D. Education, Subject, Experience, Gender & Age Requirements'}
      >
        <FieldLabel>Required Qualification</FieldLabel>
        <Dropdown
          value={qualification}
          items={AppConstants.qualificationLevels}
          onChange={onQualificationChanged}
        />
        {qualification === 'Other' ? (
          <>
            <Gap h={10} />
            <Field
              label="Custom Qualification"
              value={customQual}
              onChangeText={setCustomQual}
              hint="Enter custom qualification"
            />
          </>
        ) : null}
        <Gap h={14} />
        <FieldLabel>Required Subject / Field of Study</FieldLabel>
        <Dropdown
          value={subjectEff}
          items={subjectOptions}
          onChange={v => setSubject(v ?? subjectOptions[0])}
        />
        {subjectEff === 'Other' ? (
          <>
            <Gap h={10} />
            <Field
              label="Custom Subject / Degree"
              value={customSubj}
              onChangeText={setCustomSubj}
              hint="Enter custom subject or degree"
            />
          </>
        ) : null}
        <Gap h={14} />
        <FieldLabel>Required Experience</FieldLabel>
        <Dropdown
          value={experience}
          items={AppConstants.experienceOptions}
          onChange={v => setExperience(v ?? AppConstants.experienceOptions[0])}
        />
        <Gap h={14} />
        <View style={styles.row}>
          <View style={styles.flex}>
            <FieldLabel>Gender</FieldLabel>
            <Dropdown
              value={gender}
              items={AppConstants.genderOptions}
              onChange={v => setGender(v ?? 'Any')}
            />
          </View>
          <Gap w={12} />
          <View style={styles.flex}>
            <FieldLabel>Age / Age Range</FieldLabel>
            <Dropdown
              value={ageRange}
              items={AppConstants.ageRangeOptions}
              onChange={v => setAgeRange(v ?? 'Any')}
            />
          </View>
        </View>
        {ageRange === 'Custom' ? (
          <>
            <Gap h={10} />
            <Field
              label="Custom Age Range"
              value={customAge}
              onChangeText={setCustomAge}
              hint="e.g. 22–28 Years"
            />
          </>
        ) : null}
        <Gap h={10} />
        <InfoBanner text="Gender and Age are recorded as job listing details and are not used for automatic AI rejection." />
        <Gap h={14} />
        {/* Required Universities Dropdown (Screen 45) */}
        <FieldLabel>Preferred / Required Universities (optional)</FieldLabel>
        <Dropdown
          value={selectedReqUni}
          hint="Select a university from directory"
          items={AppConstants.universityNames}
          onChange={setSelectedReqUni}
        />
        {selectedReqUni === 'Other (Custom)' ? (
          <>
            <Gap h={8} />
            <Field
              label="Custom University Name"
              value={customReqUni}
              onChangeText={setCustomReqUni}
              hint="Enter university name"
            />
          </>
        ) : null}
        <Gap h={8} />
        <OutlinedButton
          style={styles.start}
          icon="add"
          label="Add Preferred University"
          onPress={addRequiredUniversity}
        />
        {requiredUniversities.length > 0 ? (
          <>
            <Gap h={8} />
            <Wrap spacing={8} runSpacing={6}>
              {requiredUniversities.map(u => (
                <InputChip
                  key={u}
                  label={u}
                  onDeleted={() =>
                    setRequiredUniversities(prev => prev.filter(x => x !== u))
                  }
                />
              ))}
            </Wrap>
          </>
        ) : null}
        <Gap h={12} />
        <Field
          label="Other Job Requirements (optional)"
          value={otherReq}
          onChangeText={setOtherReq}
          hint="Optional notes for manual check"
        />
      </SectionCard>
      <Gap h={16} />

      {/* Section E: Restricted Institutions / Ineligible Universities (with University Dropdown) */}
      <SectionCard title="E. Restricted Institutions / Ineligible Universities">
        <InfoBanner
          tone="warning"
          text="When a CV matches an institution listed here, the analyzer flags the application for HR review with the policy reason. Candidates are not automatically rejected on institution name alone."
        />
        <Gap h={14} />
        <FieldLabel>Select Institution / University</FieldLabel>
        <Dropdown
          value={restrictedSel}
          hint="Choose university or Other (Custom)"
          items={restrictedUniOptions}
          onChange={onRestrictedUniSelected}
        />
        {restrictedSel === 'Other (Custom)' ? (
          <>
            <Gap h={10} />
            <Field
              label="Custom Institution / University Name"
              value={instName}
              onChangeText={setInstName}
              hint="e.g. Cedar Institute of Technology"
            />
          </>
        ) : null}
        <Gap h={10} />
        <Field
          label="Institution Location"
          value={instLoc}
          onChangeText={setInstLoc}
          hint="e.g. Islamabad"
        />
        <Field
          label="Reason for Restriction"
          value={instReason}
          onChangeText={setInstReason}
          hint="e.g. EDU-04: Verify programme accreditation"
        />
        <OutlinedButton
          style={styles.start}
          icon="add"
          label="Add Institution"
          onPress={addRestrictedInstitution}
        />
        {restricted.length > 0 ? (
          <>
            <Gap h={14} />
            <View style={styles.restrictedBox}>
              {restricted.map((item, i) => (
                <View
                  key={`${item.institutionName}_${i}`}
                  style={styles.restrictedItem}
                >
                  <ListTile
                    title={item.institutionName}
                    titleStyle={styles.restrictedTitle}
                    subtitle={`${item.location} · ${item.reason}`}
                    subtitleStyle={styles.sub125}
                    trailing={
                      <TextButton
                        label="Remove"
                        color={AppColors.dangerFg}
                        onPress={() =>
                          setRestricted(prev =>
                            prev.filter((_, idx) => idx !== i),
                          )
                        }
                      />
                    }
                  />
                </View>
              ))}
            </View>
          </>
        ) : null}
      </SectionCard>
      <Gap h={18} />

      {/* Section F: Job Posting Actions */}
      <ElevatedButton
        style={styles.start}
        label={saving ? 'Saving...' : 'Post Job'}
        disabled={saving}
        onPress={() => saveJob('Open')}
      />
      <Gap h={10} />
      <View style={styles.row}>
        <OutlinedButton
          style={styles.flex}
          label="Save as Draft"
          disabled={saving}
          onPress={() => saveJob('Draft')}
        />
        <Gap w={10} />
        <OutlinedButton style={styles.flex} label="Cancel" onPress={onCancel} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'flex-start' },
  start: { alignSelf: 'flex-start' },
  h23: { fontSize: 23, fontWeight: '700' },
  muted135: { color: AppColors.textSecondary, fontSize: 13.5 },
  fieldBlock: { marginBottom: 12 },
  restrictedBox: {
    borderWidth: 1,
    borderColor: AppColors.border,
    borderRadius: 10,
  },
  restrictedItem: { paddingHorizontal: 16 },
  restrictedTitle: { fontWeight: '600', fontSize: 14 },
  sub125: { fontSize: 12.5 },
});
