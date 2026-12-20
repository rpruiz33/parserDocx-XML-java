package com.converter.docxjats.service.jats;

import org.junit.jupiter.api.Test;

import static org.hamcrest.MatcherAssert.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;

class JatsBackBuilderTest {

    @Test
    void emitsCountryAsCollaboratorInsteadOfNameWithEmptyGivenNames() {
        JatsBackBuilder builder = new JatsBackBuilder(null);
        builder.appendReference("4. Brasil. Constituição da República Federativa do Brasil de 1988. Brasília: Congresso Nacional; 1988.");

        String xml = builder.build();

        assertThat(xml, containsString("<collab>Brasil</collab>"));
        assertThat(xml, not(containsString("<surname>Brasil</surname>")));
        assertThat(xml, not(containsString("<given-names></given-names>")));
    }

    @Test
    void emitsEtAlMarkerInsteadOfTreatingAlAsAnAuthor() {
        JatsBackBuilder builder = new JatsBackBuilder(null);
        builder.appendReference("7. Eich M, Verdi MIM, Finkler M, et al. Princípios e valores implicados na prática da sedação paliativa e a eutanásia. Interface - Comunicação, Saúde, Educação. 2018;22(66):733-744.");

        String xml = builder.build();

        assertThat(xml, containsString("<etal/>"));
        assertThat(xml, not(containsString("<surname>al</surname>")));
        assertThat(xml, not(containsString("<given-names></given-names>")));
    }
}