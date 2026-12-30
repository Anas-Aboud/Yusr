import type { CasePath } from './data/cases';

export type AnswerValue = string | string[];
export type Answers = Record<string, AnswerValue>;

export interface QuestionOption {
  value: string;
  label: string;
}

export interface Question {
  id: string;
  text: string;
  help_text?: string;
  type: 'single_select' | 'multi_select';
  options: QuestionOption[];
}

export interface Activity {
  activity_name: string;
  activity_code: string;
  reason: string;
  role: 'primary' | 'additional';
  source: string;
  authority: string;
  /** Number of issued licences (2025–2026 open data) that used this activity. */
  license_count?: number;
  /** Classification seen on issued licences, when clear-cut. */
  activity_type?: 'صحي' | 'مهني';
}

export interface Candidate {
  activity_code: string;
  activity_name: string;
}

/** An alternative the user picks themselves when their answer was "not sure". */
export interface Choice {
  activity_code: string;
  activity_name: string;
  when: string;
}

export interface Permit {
  title: string;
  status: string;
  source_url: string;
}

export type AnalyzeStatus = 'matched' | 'needs_clarification' | 'needs_choice' | 'alternative_route' | 'needs_verification';
export type AnalyzeSource = 'ai' | 'local_fallback' | 'confirmation';

export interface AnalyzeResult {
  status: AnalyzeStatus;
  detected_components: string[];
  questions: Question[];
  question_number: number;
  question_total: number;
  activities: Activity[];
  candidates: Candidate[];
  choices: Choice[];
  choice_note?: string;
  /** True when the user picked (some of) the activities from offered choices. */
  user_selected?: boolean;
  permits: Permit[];
  warnings: string[];
  verification_message?: string;
  verification_actions?: string[];
  case_id?: number;
  path?: CasePath;
  source: AnalyzeSource;
  ai_available: boolean;
  model?: string;
  interaction_id: string;
}

export interface AnalyzeRequest {
  description: string;
  catalog_only?: boolean;
  answers: Answers;
  asked_questions: Question[];
  question_total?: number;
  retry_reason?: string;
  /** When the user rejected a result: the codes they rejected and, optionally, what they say is wrong. */
  rejected?: { codes: string[]; note?: string };
  /** Set when the user confirms alternatives from a "needs_choice" result. */
  confirm?: {
    choices: Choice[];
    selected: string[];
    certain: { activity_code: string; reason: string }[];
    detected_components: string[];
    warnings: string[];
  };
}
