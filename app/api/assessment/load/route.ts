import { NextRequest, NextResponse } from 'next/server';
import { getServiceSupabase, tokensMatch } from '@/app/lib/supabase-admin';

export async function POST(req: NextRequest) {
  try {
    const { assessmentId, accessToken } = await req.json();

    if (!assessmentId || !accessToken) {
      return NextResponse.json({ data: null });
    }

    const supabase = getServiceSupabase();
    if (!supabase) {
      return NextResponse.json(
        { error: 'Supabase not configured' },
        { status: 500 }
      );
    }

    const { data, error } = await supabase
      .from('assessments')
      .select('id, access_token, email, client_name, current_question, answers, report, status')
      .eq('id', assessmentId)
      .maybeSingle();

    if (error) throw error;

    if (!data || !tokensMatch(data.access_token, accessToken)) {
      return NextResponse.json({ data: null });
    }

    return NextResponse.json({
      data: {
        assessmentId: data.id,
        email: data.email,
        clientName: data.client_name,
        currentQuestion: data.current_question,
        answers: data.answers,
        report: data.report,
        status: data.status,
      },
    });
  } catch (error) {
    console.error('[API] Load error:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Load failed' },
      { status: 500 }
    );
  }
}
