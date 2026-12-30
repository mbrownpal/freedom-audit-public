import { NextRequest, NextResponse } from 'next/server';
import { createAccessToken, getServiceSupabase, tokensMatch } from '@/app/lib/supabase-admin';

export async function POST(req: NextRequest) {
  try {
    const {
      email,
      clientName,
      currentQuestion,
      answers,
      report,
      status,
      assessmentId,
      accessToken,
    } = await req.json();

    if (!email || !clientName) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
    }

    const supabase = getServiceSupabase();
    if (!supabase) {
      return NextResponse.json(
        { error: 'Supabase not configured' },
        { status: 500 }
      );
    }

    let metatype_name = null;
    let metatype_description = null;
    let gap_score = null;
    let vision_score = null;
    let reality_score = null;
    let lowest_pillar = null;

    if (status === 'complete' && report) {
      metatype_name = report.metatype_name || null;
      metatype_description = report.metatype_description || null;
      vision_score = parseFloat(report.alignment_score_vision) || null;
      reality_score = parseFloat(report.alignment_score_reality) || null;
      gap_score = vision_score && reality_score ? Math.max(0, vision_score - reality_score) : null;

      const pillars = [
        { name: 'Health', score: parseFloat(report.pillar_health) || 0 },
        { name: 'Relationships', score: parseFloat(report.pillar_relationships) || 0 },
        { name: 'Time', score: parseFloat(report.pillar_time) || 0 },
        { name: 'Mind', score: parseFloat(report.pillar_mind) || 0 },
        { name: 'Soul', score: parseFloat(report.pillar_soul) || 0 },
        { name: 'Finances', score: parseFloat(report.pillar_finances) || 0 },
      ];
      const lowestPillar = pillars.reduce((min, p) => p.score < min.score ? p : min);
      lowest_pillar = lowestPillar.name;
    }

    const payload = {
      email,
      client_name: clientName,
      current_question: currentQuestion,
      answers,
      report,
      status: status || 'in_progress',
      ...(status === 'complete' && {
        completed_at: new Date().toISOString(),
        metatype_name,
        metatype_description,
        gap_score,
        vision_score,
        reality_score,
        lowest_pillar,
      }),
    };

    let existing: { id: string; access_token: string | null } | null = null;

    if (assessmentId && accessToken) {
      const { data: row, error: lookupError } = await supabase
        .from('assessments')
        .select('id, access_token')
        .eq('id', assessmentId)
        .maybeSingle();

      if (lookupError) throw lookupError;
      if (!row || !tokensMatch(row.access_token, accessToken)) {
        return NextResponse.json({ error: 'Assessment not found' }, { status: 404 });
      }
      existing = row;
    }

    let result;
    let issuedToken = existing?.access_token || null;

    if (existing) {
      result = await supabase
        .from('assessments')
        .update(payload)
        .eq('id', existing.id)
        .eq('access_token', existing.access_token)
        .select('id, access_token')
        .single();
    } else {
      issuedToken = createAccessToken();
      result = await supabase
        .from('assessments')
        .insert([{ ...payload, access_token: issuedToken }])
        .select('id, access_token')
        .single();
    }

    if (result.error) {
      throw result.error;
    }

    if (process.env.KIT_API_SECRET) {
      try {
        const tags: string[] = [];
        if (!existing) {
          tags.push('freedom-audit-started');
        }
        if (status === 'complete') {
          tags.push('freedom-audit-complete');
        }

        if (tags.length > 0) {
          await fetch('https://api.kit.com/v4/subscribers', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-Kit-Api-Key': process.env.KIT_API_SECRET,
            },
            body: JSON.stringify({
              email_address: email,
              first_name: clientName,
              tags,
            }),
          });
        }
      } catch (kitError) {
        console.error('[API] Kit tagging error:', kitError);
      }
    }

    return NextResponse.json({
      success: true,
      assessmentId: result.data.id,
      accessToken: result.data.access_token || issuedToken,
    });
  } catch (error) {
    console.error('[API] Save error:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Save failed' },
      { status: 500 }
    );
  }
}
